// Regbooks — zayavka xabarnomasi (Cloudflare Worker)
// 1) Har yangi zayavka tushganda — darhol guruhga to'liq shablon bilan yuboradi.
// 2) Har kuni 19:00 (Toshkent) — kunlik yig'ma hisobot yuboradi.
//
// Maxfiy sozlamalar (Cloudflare secrets):
//   BITO_PHONE  BITO_PASSWORD  BITO_USERNAME  BOT_TOKEN  GROUP_ID  TRIGGER_SECRET
// Oddiy sozlama (var):
//   QUIET_IF_EMPTY  "1" — zakaz bo'lmagan kuni kunlik hisobot yuborilmaydi
// Bog'lanish: KV (yuborilgan zayavkalarni eslab qolish uchun)

const API = "https://api.bito.uz/back-api";
const TZ = 5 * 3600 * 1000; // Toshkent UTC+5
const CRON_KUNLIK = "0 14 * * *"; // 19:00 Toshkent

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

const yubor = (env, text) =>
  tg(env, "sendMessage", { chat_id: env.GROUP_ID, text, parse_mode: "HTML", disable_web_page_preview: true });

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
  const r = await yubor(env, matn);
  return { bosh: det.length, ok: r?.ok === true, xato: r?.description };
}

const sozlangan = (env) => Boolean(env.BITO_PHONE && env.BITO_PASSWORD && env.BOT_TOKEN && env.GROUP_ID && env.KV);

export default {
  async scheduled(event, env, ctx) {
    if (!sozlangan(env)) return;
    const ish = event.cron === CRON_KUNLIK ? kunlik(env, bugun()) : yangilar(env);
    ctx.waitUntil(
      ish.catch((e) => yubor(env, "⚠️ Zayavka xabarnomasi ishlamadi: " + esc(e.message)))
    );
  },

  //  /chats?key=…                      — guruh chat_id sini topadi
  //  /preview?key=…[&date=…]           — kunlik yakun matnini ko'rsatadi (yubormaydi)
  //  /last?key=…                       — oxirgi zayavka shablonini ko'rsatadi (yubormaydi)
  //  /check?key=…                      — yangi zayavkalarni tekshirib, guruhga yuboradi
  //  /daily?key=…[&date=…]             — kunlik yakunni guruhga yuboradi
  async fetch(req, env) {
    const u = new URL(req.url);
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
      if (u.pathname === "/check") return Response.json(await yangilar(env));
      if (u.pathname === "/daily") return Response.json(await kunlik(env, kun));
      return new Response("not found", { status: 404 });
    } catch (e) {
      return new Response("xato: " + e.message, { status: 500 });
    }
  },
};
