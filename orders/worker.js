// Regbooks — zayavka xabarnomasi (Cloudflare Worker)
// 1) Har yangi zayavka tushganda — darhol guruhga to'liq shablon bilan yuboradi.
// 2) Har kuni 19:00 (Toshkent) — kunlik yig'ma hisobot.
// 3) Har kuni 20:00 (Toshkent) — ombor qoldig'i Excel fayl bo'lib, xabar matnida
//    100 donadan kam qolgan kitoblar ro'yxati.
//
// 4) Qorovul (har 5 daqiqada) — Shirin omborida har bir tranzaksiya va bito ga ulangan
//    yangi qurilma haqida shaxsiy xabar.
//
// MUHIM: 1-xabar GURUHGA, qolgani esa faqat SHAXSIY chatlarga ketadi
// (obuna ro'yxati + adminlar). Hech kim topilmasa — guruhga tushadi.
//
// Maxfiy sozlamalar (Cloudflare secrets):
//   BITO_PHONE  BITO_PASSWORD  BITO_USERNAME  BOT_TOKEN  GROUP_ID  TRIGGER_SECRET
//   ADMINS      — vergul bilan ajratilgan Telegram ID lar (ixtiyoriy)
//   ADMIN_KOD   — /admin <kod> uchun bir martalik kod: birinchi yozgan odam admin bo'ladi
// Oddiy sozlama (var):
//   QUIET_IF_EMPTY  "1" — zakaz bo'lmagan kuni kunlik hisobot yuborilmaydi
// Bog'lanish: KV (yuborilgan zayavkalarni eslab qolish uchun)

import {
  MENYU, HUDUD, slug, isAdmin, indeks, saqla, kopSaqla, ochir, ochirilgan, hududAniqla, filialMatni,
  hududTugmalari, royxatTugmalari, filialTugmalari, ochirishTugmalari, qidir,
  holatOl, holatQoy, raqamlarniAjrat,
} from "./branches.js";
import { qoldiqlar, kamMatni, qoldiqJadval, faylNomi, CHEGARA } from "./ombor.js";
import { xlsx } from "./xlsx.js";
import {
  SHIRIN_OMBOR, savdoMatni, qurilmaMatni, qurilmaHolati, qurilmaOzgardi,
} from "./qorovul.js";

const API = "https://api.bito.uz/back-api";
const TZ = 5 * 3600 * 1000; // Toshkent UTC+5
const CRON_KUNLIK = "0 14 * * *"; // 19:00 Toshkent
const CRON_OMBOR = "0 15 * * *"; // 20:00 Toshkent — ombor qoldig'i (Excel)

const bugun = (t = Date.now()) => new Date(t + TZ).toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const son = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU").replace(/ /g, " ");

const p2 = (x) => String(x).padStart(2, "0");

function vaqt(iso) {
  const d = new Date(new Date(iso).getTime() + TZ);
  return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} · ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

// Toshkent vaqtida faqat soat:daqiqa
function soat(iso) {
  const d = new Date(new Date(iso).getTime() + TZ);
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

const HOLAT = {
  new: "Yangi", accepted: "Qabul qilingan", in_progress: "Jarayonda",
  done: "Bajarildi", canceled: "Bekor qilingan",
};

// ---------- bito ----------
async function bitoLogin(env) {
  const r = await fetch(`${API}/admin/v2/login`, {
    method: "POST",
    headers: { "content-type": "application/json", lang: "uz", origin: "https://regbooks.bito.uz" },
    body: JSON.stringify({
      phone_number: env.BITO_PHONE,
      password: env.BITO_PASSWORD,
      username: env.BITO_USERNAME || "regbooks",
    }),
  });
  const j = await r.json();
  const token = j?.data?.token;
  if (!token) throw new Error("bito login muvaffaqiyatsiz: " + (j?.message || r.status));
  return token;
}

async function bito(token, path, body) {
  const r = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json", lang: "uz",
      authorization: `Bearer ${token}`, origin: "https://regbooks.bito.uz",
    },
    body: JSON.stringify(body ?? {}),
  });
  const j = await r.json();
  if (j?.code !== 0) throw new Error(`${path}: ${j?.message || r.status}`);
  return j.data;
}

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

const yuborGa = (env, chat, text) =>
  tg(env, "sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true });

const yubor = (env, text) => yuborGa(env, env.GROUP_ID, text);

// Admin — ADMINS secret dagi ID lar, ustiga KV dagi ro'yxat (/admin kodi bilan qo'shilganlar).
const kvAdminlar = async (kv) => (await kv.get("adminlar", "json")) || [];

const envAdminlar = (env) =>
  String(env.ADMINS || "").split(",").map((s) => s.trim()).filter(Boolean);

// Kechki hisobotlar (kunlik yakun va ombor qoldig'i) GURUHGA EMAS, shaxsiy chatlarga ketadi:
// obuna ro'yxati + adminlar. Hech kim topilmasa — yo'qolib ketmasin deb guruhga tushadi.
async function hisobotQabul(env) {
  const royxat = [
    ...(await obunaRoyxat(env.KV)),
    ...(await kvAdminlar(env.KV)),
    ...envAdminlar(env),
  ].map(String);
  const yagona = [...new Set(royxat)];
  return yagona.length ? yagona : [String(env.GROUP_ID)];
}

async function adminMi(env, uid) {
  if (isAdmin(env, uid)) return true;
  return (await kvAdminlar(env.KV)).map(String).includes(String(uid));
}

// Fayl (Excel) yuboradi — multipart, JSON emas.
const XLSX_TURI = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function hujjatYubor(env, { chat, data, nom, izoh }) {
  const fd = new FormData();
  fd.append("chat_id", String(chat ?? env.GROUP_ID));
  if (izoh) {
    fd.append("caption", izoh);
    fd.append("parse_mode", "HTML");
  }
  fd.append("document", new Blob([data], { type: XLSX_TURI }), nom);
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: "POST", body: fd });
  return r.json();
}

// ---------- 1) bitta zayavka shabloni ----------
export function zayavkaMatni(d) {
  const prods = [...(d.products || [])].sort((a, b) => (b.amount || 0) - (a.amount || 0));
  const jami = prods.reduce((s, p) => s + (p.amount || 0), 0);
  const c = d.customer || {};
  return [
    `🧾 <b>Yangi zayavka</b> — #${esc(d.uuid)}`,
    "",
    `🏢 <b>${esc(c.name || "—")}</b>`,
    `📞 ${esc(c.phone_number || "—")}`,
    `🕒 ${esc(vaqt(d.date))}`,
    "",
    `📚 <b>Kitoblar — ${prods.length} nom</b>`,
    ...prods.map((p) => `${son(p.amount)} × ${esc(p.name || "—")}`),
    "",
    "━━━━━━━━━━━━━━━",
    `📦 Jami: <b>${son(jami)} dona</b>`,
    `💰 Summa: <b>${son(d.total_price)} so'm</b>`,
    `🔖 Holati: ${esc(HOLAT[d.state] || d.state)}`,
  ].join("\n");
}

// ---------- 2) kunlik yig'ma ----------
export function kunlikMatni(kun, buyurtmalar) {
  if (!buyurtmalar.length) return `📊 <b>${kun}</b>\n\nBugun zayavka tushmadi.`;
  let jamiKitob = 0, jamiSum = 0;
  const qatorlar = buyurtmalar
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((d) => {
      const kitob = (d.products || []).reduce((s, p) => s + (p.amount || 0), 0);
      jamiKitob += kitob; jamiSum += d.total_price || 0;
      return (
        `• <b>${esc(d.customer?.name || "—")}</b> — #${esc(d.uuid)}\n` +
        `   ${son(kitob)} dona · ${(d.products || []).length} nom · ${son(d.total_price)} so'm` +
        ` · ${esc(HOLAT[d.state] || d.state)} · ${esc(soat(d.date))}`
      );
    });
  return [
    `📊 <b>Kunlik yakun — ${kun}</b>`, "",
    ...qatorlar, "",
    "━━━━━━━━━━━━━━━",
    `Jami: <b>${buyurtmalar.length} ta zayavka</b> · <b>${son(jamiKitob)} dona</b> · <b>${son(jamiSum)} so'm</b>`,
  ].join("\n");
}

// ---------- ma'lumot olish ----------
async function buyurtmalar(token, { limit = 200 } = {}) {
  const s = await bito(token, "admin/sale-order/get-paging", { page: 1, limit });
  return s?.data || [];
}

async function tafsilot(token, ids) {
  if (!ids.length) return [];
  const out = [];
  for (let i = 0; i < ids.length; i += 25) {
    out.push(...(await bito(token, "admin/sale-order/get-by-ids", { ids: ids.slice(i, i + 25) })));
  }
  return out;
}

// ---------- yangi zayavkalarni yuborish ----------
async function yangilar(env, { quruq = false } = {}) {
  const token = await bitoLogin(env);
  const ro = await buyurtmalar(token, { limit: 50 });

  // Birinchi ishga tushish: mavjudlarini "yuborilgan" deb belgilaymiz, guruhga hech narsa ketmaydi.
  const ekilgan = await env.KV.get("seeded");
  if (!ekilgan) {
    await Promise.all(ro.map((o) => env.KV.put(`posted:${o._id}`, "1", { expirationTtl: 60 * 60 * 24 * 90 })));
    await env.KV.put("seeded", new Date().toISOString());
    return { seeded: ro.length };
  }

  const yangi = [];
  for (const o of ro) {
    if (!(await env.KV.get(`posted:${o._id}`))) yangi.push(o);
  }
  if (!yangi.length) return { yangi: 0 };

  const det = await tafsilot(token, yangi.map((o) => o._id));
  det.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  let yuborilgan = 0;
  for (const d of det) {
    if (quruq) { yuborilgan++; continue; }
    const r = await yubor(env, zayavkaMatni(d));
    if (r?.ok) {
      await env.KV.put(`posted:${d._id}`, "1", { expirationTtl: 60 * 60 * 24 * 90 });
      yuborilgan++;
    }
  }
  return { yangi: yangi.length, yuborilgan };
}

// ---------- kunlik yakun ----------
async function kunlik(env, kun, { quruq = false } = {}) {
  const token = await bitoLogin(env);
  const ro = (await buyurtmalar(token)).filter((o) => String(o.date || "").slice(0, 10) === kun);
  const det = await tafsilot(token, ro.map((o) => o._id));
  const matn = kunlikMatni(kun, det);
  if (quruq) return { bosh: det.length, matn };
  if (!det.length && String(env.QUIET_IF_EMPTY || "") === "1") return { bosh: 0, skipped: true };
  const yuborildi = [];
  for (const chat of await hisobotQabul(env)) {
    const r = await yuborGa(env, chat, matn);
    yuborildi.push({ chat, ok: r?.ok === true, xato: r?.description });
  }
  return { bosh: det.length, yuborildi };
}

// ---------- Telegram bot: filiallar bo'limi ----------
const javob = (env, chat, text, extra = {}) =>
  tg(env, "sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });

async function filialKorsat(env, chat, id, admin) {
  const b = await env.KV.get(`br:${id}`, "json");
  if (!b) return javob(env, chat, "Filial topilmadi.");
  await javob(env, chat, filialMatni(b), { reply_markup: filialTugmalari(id, b, admin) });
  if (b.lat && b.long) {
    await tg(env, "sendLocation", { chat_id: chat, latitude: b.lat, longitude: b.long });
  }
}

async function tahrirYoki(env, chat, msgId, matn, kb) {
  if (msgId) {
    return tg(env, "editMessageText", {
      chat_id: chat, message_id: msgId, text: matn, parse_mode: "HTML", reply_markup: kb,
    });
  }
  return javob(env, chat, matn, { reply_markup: kb });
}

async function hududKorsat(env, chat, msgId) {
  const idx = await indeks(env.KV);
  if (!idx.length) return javob(env, chat, "Filiallar ro'yxati hali bo'sh.");
  return tahrirYoki(
    env, chat, msgId,
    `🏢 <b>Filiallar</b> — ${idx.length} ta\n\nHududni tanlang yoki filial nomini yozib qidiring.`,
    hududTugmalari(idx)
  );
}

async function royxatKorsat(env, chat, hudud, admin, msgId) {
  const idx = await indeks(env.KV);
  const soni = idx.filter((x) => x.hudud === hudud).length;
  const h = HUDUD[hudud] || HUDUD.viloyat;
  return tahrirYoki(
    env, chat, msgId,
    `${h.emoji} <b>${h.nom}</b> — ${soni} ta filial`,
    royxatTugmalari(idx, hudud, admin)
  );
}

async function botUpdate(env, upd) {
  const cq = upd.callback_query;
  if (cq) {
    const chat = cq.message?.chat?.id;
    const uid = cq.from?.id;
    const admin = await adminMi(env, uid);
    const d = cq.data || "";
    await tg(env, "answerCallbackQuery", { callback_query_id: cq.id });
    if (d === "hud") return hududKorsat(env, chat, cq.message.message_id);
    if (d.startsWith("h:")) {
      return royxatKorsat(env, chat, d.split(":")[1], admin, cq.message.message_id);
    }
    if (d.startsWith("b:")) return filialKorsat(env, chat, d.slice(2), admin);
    if (!admin) return;
    if (d.startsWith("hud:")) {
      const id = d.slice(4);
      const b = await env.KV.get(`br:${id}`, "json");
      if (!b) return;
      await saqla(env.KV, id, { ...b, hudud: b.hudud === "shahar" ? "viloyat" : "shahar" });
      return filialKorsat(env, chat, id, admin);
    }
    if (d.startsWith("delok:")) {
      const id = d.slice(6);
      const b = await env.KV.get(`br:${id}`, "json");
      await ochir(env.KV, id);
      await javob(env, chat, `🗑 <b>${(b?.name || id)}</b> o'chirildi.`);
      return royxatKorsat(env, chat, b?.hudud || "shahar", admin);
    }
    if (d.startsWith("del:")) {
      const id = d.slice(4);
      const b = await env.KV.get(`br:${id}`, "json");
      if (!b) return;
      return javob(env, chat, `🗑 <b>${b.name}</b> ro'yxatdan o'chirilsinmi?`, {
        reply_markup: ochirishTugmalari(id, b.hudud),
      });
    }
    if (d.startsWith("tel:")) {
      await holatQoy(env.KV, uid, { step: "tel", id: d.slice(4) });
      return javob(env, chat, "📞 Raqamlarni yuboring — har birini yangi qatordan yoki vergul bilan.");
    }
    if (d.startsWith("loc:")) {
      await holatQoy(env.KV, uid, { step: "loc", id: d.slice(4) });
      return javob(env, chat, "📍 Lokatsiyani yuboring: 📎 → Location.");
    }
    if (d === "yangi") {
      await holatQoy(env.KV, uid, { step: "nom" });
      return javob(env, chat, "🏢 Yangi filial nomini yozing.");
    }
    return;
  }

  const m = upd.message;
  if (!m || m.chat?.type !== "private") return; // guruhdagi yozishmalarga aralashmaymiz
  const chat = m.chat.id;
  const uid = m.from?.id;
  const admin = await adminMi(env, uid);
  const matn = (m.text || "").trim();

  // Botga kim yozganini eslab qolamiz — admin ID sini aniqlash uchun (faqat id va ism).
  await env.KV.put(
    "lastuser",
    JSON.stringify({
      id: uid,
      ism: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(" "),
      username: m.from?.username || null,
      vaqt: new Date().toISOString(),
    }),
    { expirationTtl: 60 * 60 * 24 }
  );

  if (matn === "/id") return javob(env, chat, `Sizning ID: <code>${uid}</code>`);

  // Birinchi admin o'zini o'zi qo'shadi: /admin <kod>. Ro'yxat bo'shligida bir martagina ishlaydi.
  if (matn.startsWith("/admin")) {
    const kod = matn.slice(6).trim();
    const bor = await kvAdminlar(env.KV);
    if (bor.length) return javob(env, chat, admin ? "Siz allaqachon adminsiz." : "Admin allaqachon tayinlangan.");
    if (!env.ADMIN_KOD || kod !== env.ADMIN_KOD) return javob(env, chat, "Kod noto'g'ri.");
    await env.KV.put("adminlar", JSON.stringify([String(uid)]));
    return javob(env, chat, `✅ Siz admin bo'ldingiz.\n\n/hisobot — ombor qoldig'ini shu yerga yuboradi\n/obuna — har kuni 20:00 da shaxsiy xabar\n/obunabekor — to'xtatish`);
  }

  if (matn === "/hisobot" || matn === "/qoldiq") {
    if (!admin) return javob(env, chat, "Bu buyruq faqat adminlar uchun.");
    await javob(env, chat, "⏳ bito dan qoldiq olinyapti…");
    try {
      await omborHisobot(env, { kimga: chat });
    } catch (e) {
      return javob(env, chat, "⚠️ Olinmadi: " + esc(e.message));
    }
    return;
  }

  if (matn === "/obuna" || matn === "/obunabekor") {
    if (!admin) return javob(env, chat, "Bu buyruq faqat adminlar uchun.");
    const qoshilsin = matn === "/obuna";
    await obunaQoy(env.KV, chat, qoshilsin);
    return javob(
      env, chat,
      qoshilsin
        ? "✅ Obuna qilindi. Har kuni soat 20:00 da ombor qoldig'i shu yerga ham tushadi."
        : "🔕 Obuna bekor qilindi. Guruhga yuborilishi davom etadi."
    );
  }
  if (matn === "/start") {
    return javob(
      env, chat,
      "Assalomu alaykum! 👋\n\nBu bot orqali <b>filial ma'lumotlarini</b> topishingiz mumkin: telefon raqami va lokatsiya.\n\nPastdagi <b>🏢 Filiallar</b> tugmasini bosing yoki filial nomini yozing.",
      { reply_markup: MENYU }
    );
  }

  // admin oqimi
  const st = admin ? await holatOl(env.KV, uid) : null;
  if (st?.step === "loc" && m.location) {
    const b = (await env.KV.get(`br:${st.id}`, "json")) || {};
    await saqla(env.KV, st.id, { ...b, lat: m.location.latitude, long: m.location.longitude });
    await holatQoy(env.KV, uid, null);
    await javob(env, chat, "✅ Lokatsiya saqlandi.");
    return filialKorsat(env, chat, st.id, admin);
  }
  if (st?.step === "tel" && matn) {
    const raqamlar = raqamlarniAjrat(matn);
    if (!raqamlar.length) return javob(env, chat, "Raqam topilmadi. Masalan: +998 90 123 45 67");
    const b = (await env.KV.get(`br:${st.id}`, "json")) || {};
    await saqla(env.KV, st.id, { ...b, phones: raqamlar });
    await holatQoy(env.KV, uid, null);
    await javob(env, chat, `✅ ${raqamlar.length} ta raqam saqlandi.`);
    return filialKorsat(env, chat, st.id, admin);
  }
  if (st?.step === "nom" && matn) {
    const id = slug(matn);
    await saqla(env.KV, id, { name: matn, phones: [], hudud: hududAniqla({ name: matn }) });
    await holatQoy(env.KV, uid, null);
    await javob(env, chat, "✅ Filial qo'shildi.");
    return filialKorsat(env, chat, id, admin);
  }

  if (matn === "🏢 Filiallar") return hududKorsat(env, chat);

  if (matn.length >= 2) {
    const topildi = qidir(await indeks(env.KV), matn);
    if (topildi.length === 1) return filialKorsat(env, chat, topildi[0].id, admin);
    if (topildi.length) {
      return javob(env, chat, `🔎 <b>${topildi.length} ta filial topildi</b>`, {
        reply_markup: { inline_keyboard: topildi.map((x) => [{ text: x.name, callback_data: `b:${x.id}` }]) },
      });
    }
    return javob(env, chat, "Bunday filial topilmadi. 🏢 Filiallar tugmasidan ro'yxatni ko'ring.", { reply_markup: MENYU });
  }
}

// ---------- 3) ombor qoldig'i: matn + Excel ----------
const sanaDM = (kun) => String(kun).split("-").reverse().join(".");

// Kuniga bir marta hisobot oladiganlar (guruhdan tashqari) — shaxsiy chat id lari
const obunaRoyxat = async (kv) => (await kv.get("obuna", "json")) || [];

async function obunaQoy(kv, chat, qoshilsin) {
  const bor = await obunaRoyxat(kv);
  const id = String(chat);
  const yangi = qoshilsin ? [...new Set([...bor, id])] : bor.filter((x) => String(x) !== id);
  await kv.put("obuna", JSON.stringify(yangi));
  return yangi;
}

// kimga: bitta chat id — faqat o'shanga yuboradi. Bo'lmasa: guruh + obunachilar.
async function omborHisobot(env, { quruq = false, kimga = null } = {}) {
  const token = await bitoLogin(env);
  const d = await bito(token, "admin/goods/get-choose/with-quantity", { page: 1, limit: 500 });
  const satrlar = qoldiqlar(d?.data || []);
  const kun = bugun();
  const matn = kamMatni(satrlar, { sana: sanaDM(kun) });
  const kam = satrlar.filter((r) => r.sotuvda < CHEGARA).length;
  if (quruq) return { matn, nomlar: satrlar.length, kam };

  const fayl = xlsx(qoldiqJadval(satrlar));
  const izoh = `📦 <b>Ombor qoldig'i</b> — ${sanaDM(kun)} · ${satrlar.length} nom`;
  const qabul = kimga ? [String(kimga)] : await hisobotQabul(env);

  const natija = [];
  for (const chat of qabul) {
    const m = await yuborGa(env, chat, matn);
    const h = await hujjatYubor(env, { chat, data: fayl, nom: faylNomi(kun), izoh });
    natija.push({ chat, matnOk: m?.ok === true, faylOk: h?.ok === true, xato: m?.description || h?.description });
  }
  return { nomlar: satrlar.length, kam, yuborildi: natija };
}

// ---------- 4) qorovul: omborda tranzaksiya va yangi qurilma ----------
// Har 5 daqiqada ishlaydi. Birinchi ishga tushganda mavjudlari jimgina belgilanadi,
// shuning uchun eski 2900 ta savdo birdan tushib ketmaydi.
async function qorovul(env, { quruq = false } = {}) {
  const token = await bitoLogin(env);
  const qabul = await hisobotQabul(env);
  const xabar = async (matn) => {
    if (quruq) return;
    for (const chat of qabul) await yuborGa(env, chat, matn);
  };
  const birinchi = (await env.KV.get("qorovul_seeded")) === null;

  // --- omborda savdo (tranzaksiya) ---
  const td = await bito(token, "admin/trade/get-paging", { page: 1, limit: 50 });
  const savdolar = (td?.data || []).filter((t) => (t.warehouse?._id || "") === SHIRIN_OMBOR);
  const yangiSavdo = [];
  for (const t of savdolar) {
    if (await env.KV.get(`sv:${t._id}`)) continue;
    yangiSavdo.push(t);
  }
  // eskidan yangiga qarab yuboriladi
  for (const t of [...yangiSavdo].reverse()) {
    if (!birinchi) await xabar(savdoMatni(t));
    if (!quruq) await env.KV.put(`sv:${t._id}`, "1", { expirationTtl: 60 * 60 * 24 * 90 });
  }

  // --- bito ga ulangan qurilmalar ---
  const qd = await bito(token, "admin/settings/device/get-paging", { page: 1, limit: 100 });
  const qurilmalar = qd?.data || [];
  const yangiQurilma = [];
  for (const d of qurilmalar) {
    const hozir = qurilmaHolati(d);
    const eski = await env.KV.get(`qr:${d._id}`, "json");
    if (!qurilmaOzgardi(eski, hozir)) continue;
    yangiQurilma.push({ nom: hozir.nom, sabab: eski ? "ozgardi" : "yangi" });
    if (!birinchi) await xabar(qurilmaMatni(d, eski ? "ozgardi" : "yangi"));
    if (!quruq) await env.KV.put(`qr:${d._id}`, JSON.stringify(hozir));
  }

  if (birinchi && !quruq) await env.KV.put("qorovul_seeded", new Date().toISOString());
  return {
    birinchi,
    savdo: { omborda: savdolar.length, yangi: yangiSavdo.length },
    qurilma: { jami: qurilmalar.length, ozgargan: yangiQurilma },
  };
}

const sozlangan = (env) => Boolean(env.BITO_PHONE && env.BITO_PASSWORD && env.BOT_TOKEN && env.GROUP_ID && env.KV);

export default {
  async scheduled(event, env, ctx) {
    if (!sozlangan(env)) return;
    const ish = event.cron === CRON_OMBOR ? omborHisobot(env)
      : event.cron === CRON_KUNLIK ? kunlik(env, bugun())
      : yangilar(env).then(() => qorovul(env)); // har 5 daqiqada: zayavka + qorovul
    // Xatoni guruh emas, hisobot oluvchilar ko'rsin
    ctx.waitUntil(
      ish.catch(async (e) => {
        const matn = "⚠️ Zayavka xabarnomasi ishlamadi: " + esc(e.message);
        for (const chat of await hisobotQabul(env)) await yuborGa(env, chat, matn);
      })
    );
  },

  //  /chats?key=…                      — guruh chat_id sini topadi
  //  /preview?key=…[&date=…]           — kunlik yakun matnini ko'rsatadi (yubormaydi)
  //  /last?key=…                       — oxirgi zayavka shablonini ko'rsatadi (yubormaydi)
  //  /check?key=…                      — yangi zayavkalarni tekshirib, guruhga yuboradi
  //  /daily?key=…[&date=…]             — kunlik yakunni guruhga yuboradi
  //  /ombor?key=…                      — kam qolgan kitoblar matnini ko'rsatadi (yubormaydi)
  //  /qorovul?key=…[&quruq=1]          — ombordagi yangi savdo va qurilmalarni tekshiradi
  //  /omborxls?key=…                   — ombor qoldig'ini matn + Excel qilib guruhga yuboradi
  async fetch(req, env) {
    const u = new URL(req.url);

    // Telegram webhook
    if (req.method === "POST" && env.TRIGGER_SECRET && u.pathname === `/tg/${env.TRIGGER_SECRET}`) {
      try {
        await botUpdate(env, await req.json());
      } catch (e) {
        console.log("bot xato:", e.message);
      }
      return new Response("ok");
    }

    if (!env.TRIGGER_SECRET || u.searchParams.get("key") !== env.TRIGGER_SECRET) {
      return new Response("not found", { status: 404 });
    }
    const kun = u.searchParams.get("date") || bugun();
    const matnJavob = (s) => new Response(s, { headers: { "content-type": "text/plain; charset=utf-8" } });
    try {
      if (u.pathname === "/chats") {
        const upd = await tg(env, "getUpdates", { limit: 50 });
        const chats = new Map();
        for (const x of upd?.result || []) {
          const c = x.message?.chat || x.my_chat_member?.chat || x.channel_post?.chat;
          if (c) chats.set(c.id, `${c.id}  —  ${c.title || c.username || c.first_name || ""} (${c.type})`);
        }
        const list = [...chats.values()];
        return matnJavob(
          list.length
            ? "Topilgan chatlar:\n\n" + list.join("\n") + "\n\nGuruhnikini GROUP_ID ga yozing."
            : "Chat topilmadi. Botni guruhga qo'shing va guruhda bitta xabar yozing."
        );
      }
      if (u.pathname === "/preview") return matnJavob((await kunlik(env, kun, { quruq: true })).matn);
      if (u.pathname === "/last") {
        const token = await bitoLogin(env);
        const ro = await buyurtmalar(token, { limit: 1 });
        if (!ro.length) return matnJavob("zayavka yo'q");
        const [d] = await tafsilot(token, [ro[0]._id]);
        return matnJavob(zayavkaMatni(d));
      }
      if (u.pathname === "/seedbranches") {
        // bito dan filiallarni va zayavkalardagi yetkazish manzillarini olib, KV ga yozadi.
        // Mavjud yozuvlar ustiga yozilmaydi — faqat bo'sh maydonlar to'ldiriladi.
        const token = await bitoLogin(env);
        const mijozlar = (await bito(token, "admin/sale/customer/get-all", {}) || [])
          .filter((c) => /^regist/i.test(c.name || ""));
        const ro = await buyurtmalar(token);
        const loc = new Map();
        for (const o of ro.sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
          const da = o.delivery_address, nm = o.customer?.name;
          if (nm && da?.lat && da?.long) loc.set(nm, { lat: da.lat, long: da.long, address: da.human_address?.address });
        }
        const royxat = [];
        let yangi = 0, yangilandi = 0;
        let otkazildi = 0;
        for (const c of mijozlar) {
          const id = slug(c.name);
          if (await ochirilgan(env.KV, id)) { otkazildi++; continue; } // qo'lda o'chirilgan
          const bor = (await env.KV.get(`br:${id}`, "json")) || null;
          const l = loc.get(c.name) || {};
          const data = {
            name: c.name,
            phones: bor?.phones?.length ? bor.phones : (c.phone_number ? [c.phone_number] : []),
            lat: bor?.lat ?? l.lat,
            long: bor?.long ?? l.long,
            address: bor?.address ?? l.address,
          };
          data.hudud = bor?.hudud || hududAniqla(data);
          royxat.push({ id, data });
          bor ? yangilandi++ : yangi++;
        }
        await kopSaqla(env.KV, royxat); // indeks bir marta yoziladi — KV limitiga urilmaslik uchun
        return Response.json({
          filiallar: mijozlar.length, yangi, yangilandi, otkazildi,
          shahar: royxat.filter((x) => x.data.hudud === "shahar").length,
          viloyat: royxat.filter((x) => x.data.hudud === "viloyat").length,
        });
      }
      if (u.pathname === "/check") return Response.json(await yangilar(env));
      if (u.pathname === "/daily") return Response.json(await kunlik(env, kun));
      if (u.pathname === "/ombor") return matnJavob((await omborHisobot(env, { quruq: true })).matn);
      if (u.pathname === "/qorovul") return Response.json(await qorovul(env, { quruq: u.searchParams.get("quruq") === "1" }));
      if (u.pathname === "/omborxls") {
        // ?kimga=<chat_id> — faqat o'sha chatga yuboradi (guruhga tegmaydi)
        return Response.json(await omborHisobot(env, { kimga: u.searchParams.get("kimga") }));
      }
      return new Response("not found", { status: 404 });
    } catch (e) {
      return new Response("xato: " + e.message, { status: 500 });
    }
  },
};
