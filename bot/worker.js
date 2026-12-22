// Registan Academy — test boti (Cloudflare Worker, Telegram webhook)
// Ishlash tartibi (Uchtepa filiallari boti kabi):
//   kanal posti "Boshlash" tugmasi -> t.me/<bot>?start=test_<id> -> test haqida qisqa ma'lumot + "Boshlash"
//   10 ta savol, 15 daqiqa, har kim bir marta; test ~1 sutka ochiq (opens..closes, Toshkent vaqti)
//   yopilgach: TOP-3 ga tabrik (sertifikat va bepul sinov darsi), adminga yakun.
// KV kalitlari:
//   quiz:<id>        {id, title, topics?, point? (har savol balli), opens:"YYYY-MM-DD HH:MM", closes:"YYYY-MM-DD HH:MM", limit_min, questions:[{q, o:[..], c, e}]}
//   user:<uid>       {name, username, joined, state}
//   att:<id>:<uid>   {i, ans:[], start, end, time, score, done, timeout}
//   res:<id>:<uid>   "" (metadata: {name, score, time})
//   wrapped:<id>     "1" — yakun yuborilgan

const TZ = 5 * 3600 * 1000; // Toshkent UTC+5
const TTL = { expirationTtl: 60 * 60 * 24 * 60 };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmtTime = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const tash = (str) => Date.parse(str.replace(" ", "T") + ":00Z") - TZ; // "YYYY-MM-DD HH:MM" (Toshkent) -> ms
const human = (str) => { const [d, t] = str.split(" "); const [, m, dd] = d.split("-"); return `${dd}.${m} soat ${t}`; };

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!j.ok && method !== "setMessageReaction") DBG.push(`${method}: ${j.description}`);
  return j;
}
let DBG = [];
const send = (env, chat_id, text, extra = {}) => tg(env, "sendMessage", { chat_id, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });
const getJ = async (env, k) => { const v = await env.KV.get(k); return v ? JSON.parse(v) : null; };
const putJ = (env, k, v, opt) => env.KV.put(k, JSON.stringify(v), opt);
const isAdmin = (env, uid) => String(env.ADMINS || "").split(",").map(s => s.trim()).includes(String(uid));

// "Karimova A." ko'rinishi (natijalarda filiallar kabi)
function shortName(full) {
  const p = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return p[0] || "O‘quvchi";
  return `${p[p.length - 1]} ${p[0][0].toUpperCase()}.`;
}
async function ensureUser(env, from) {
  let u = await getJ(env, `user:${from.id}`);
  if (!u || !u.name) {
    u = { ...(u || {}), joined: u?.joined || Date.now(), name: [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 40) || "O‘quvchi", username: from.username || null, state: null };
    await putJ(env, `user:${from.id}`, u);
  }
  return u;
}

async function allQuizzes(env) {
  const out = []; let cursor;
  do {
    const r = await env.KV.list({ prefix: "quiz:", cursor });
    for (const k of r.keys) out.push(k.name.slice(5));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out.sort();
}
// hozir ochiq test / keyingi / oxirgi
async function findQuiz(env, mode = "active") {
  const now = Date.now(), ids = await allQuizzes(env);
  const qs = (await Promise.all(ids.map(id => getJ(env, `quiz:${id}`)))).filter(q => q && q.opens && q.closes);
  if (mode === "active") return qs.find(q => tash(q.opens) <= now && now < tash(q.closes)) || null;
  if (mode === "next") return qs.filter(q => tash(q.opens) > now).sort((a, b) => tash(a.opens) - tash(b.opens))[0] || null;
  return qs.filter(q => tash(q.opens) <= now).sort((a, b) => tash(b.closes) - tash(a.closes))[0] || null;
}

const startBtn = (id) => ({ inline_keyboard: [[{ text: "🚀 Boshlash", callback_data: `go:${id}` }]] });

function questionView(quiz, i, note = "") {
  const q = quiz.questions[i];
  const text = (note ? note + "\n\n" : "") + `❓ <b>${i + 1}/${quiz.questions.length}</b>\n\n${esc(q.q)}`;
  const kb = q.o.map((o, k) => [{ text: o.length > 60 ? o.slice(0, 57) + "…" : o, callback_data: `a:${quiz.id}:${i}:${k}` }]);
  return [text, kb];
}
function show(env, chat, msgId, text, kb) {
  const extra = kb ? { reply_markup: { inline_keyboard: kb } } : {};
  if (msgId) return tg(env, "editMessageText", { chat_id: chat, message_id: msgId, text, parse_mode: "HTML", ...extra });
  return send(env, chat, text, extra);
}

// test haqida ma'lumot (kanal postidagidek) + "Boshlash"
async function intro(env, from, chat, id) {
  const quiz = id ? await getJ(env, `quiz:${id}`) : await findQuiz(env, "active");
  if (!quiz) {
    const nx = await findQuiz(env, "next");
    return send(env, chat, nx ? `⏳ Hozir ochiq test yo‘q.\nKeyingi test: <b>${esc(nx.title)}</b> — ${human(nx.opens)} da boshlanadi.` : "⏳ Hozir ochiq test yo‘q. Keyingi test kanalda e’lon qilinadi.");
  }
  const now = Date.now();
  if (!isAdmin(env, from.id)) {
    if (now < tash(quiz.opens)) return send(env, chat, `⏳ <b>${esc(quiz.title)}</b>\nTest ${human(quiz.opens)} da ochiladi.`);
    if (now >= tash(quiz.closes)) return send(env, chat, `⌛ <b>${esc(quiz.title)}</b> testi yopilgan.\nKeyingi testni kanalda kuting!`);
  }
  const att = await getJ(env, `att:${quiz.id}:${from.id}`);
  if (att && att.done) return send(env, chat, `✅ Siz bu testda qatnashgansiz: <b>${pts(quiz, att.score)}</b> (${fmtTime(att.time)}).\nHar kim bir marta qatnashadi.`);
  if (att) { const [t, kb] = questionView(quiz, att.i); return show(env, chat, null, t, kb); }
  return send(env, chat,
    `🏆 <b>Kunlik test: ${esc(quiz.title)}</b>\n\n${quiz.topics ? `📚 Mavzular: ${esc(quiz.topics)}\n` : ""}📝 ${quiz.questions.length} ta savol · ⏱ ${quiz.limit_min || 15} daqiqa${quiz.point ? ` · har biri ${quiz.point} ball` : ""}\n📅 Test ${human(quiz.closes)} gacha ochiq\n🥇🥈🥉 TOP-3 ga <b>Registon sertifikati</b> va <b>bepul sinov darsi</b>!\n\n👇 Boshlash uchun tugmani bosing. Har kim bir marta qatnashadi.`,
    { reply_markup: startBtn(quiz.id) });
}

async function begin(env, cb, id) {
  const from = cb.from, chat = cb.message.chat.id, mid = cb.message.message_id;
  await ensureUser(env, from);
  const quiz = await getJ(env, `quiz:${id}`);
  if (!quiz) return show(env, chat, mid, "Test topilmadi.");
  const now = Date.now();
  if (!isAdmin(env, from.id) && (now < tash(quiz.opens) || now >= tash(quiz.closes))) return show(env, chat, mid, "⌛ Bu test hozir ochiq emas.");
  let att = await getJ(env, `att:${id}:${from.id}`);
  if (att && att.done) return show(env, chat, mid, `✅ Siz bu testda qatnashgansiz: <b>${pts(quiz, att.score)}</b>.`);
  if (!att) { att = { i: 0, ans: [], start: now, done: false }; await putJ(env, `att:${id}:${from.id}`, att, TTL); }
  const [t, kb] = questionView(quiz, att.i, `⏱ ${quiz.limit_min || 15} daqiqa. Omad!`);
  return show(env, chat, mid, t, kb);
}

async function finish(env, from, chat, mid, quiz, att, note = "") {
  att.done = true; att.end = Date.now(); att.time = att.end - att.start;
  att.score = att.ans.reduce((s, a, n) => s + (a === quiz.questions[n].c ? 1 : 0), 0);
  await putJ(env, `att:${quiz.id}:${from.id}`, att, TTL);
  const user = await ensureUser(env, from);
  await env.KV.put(`res:${quiz.id}:${from.id}`, "", { metadata: { name: user.name, score: att.score, time: att.time }, ...TTL });
  const wrong = quiz.questions.map((q, n) => ({ q, n, a: att.ans[n] })).filter(x => x.a !== x.q.c);
  let text = (note ? note + "\n\n" : "") + `🏁 <b>Test tugadi!</b>\n\nNatija: <b>${pts(quiz, att.score)}</b> (${att.score}/${quiz.questions.length} to‘g‘ri) · Vaqt: <b>${fmtTime(att.time)}</b>\n`;
  text += !wrong.length ? "\n🔥 Ajoyib! Hammasi to‘g‘ri!" : `\n📚 <b>Xatolar tahlili:</b>\n` +
    wrong.map(x => `\n<b>${x.n + 1}.</b> ${esc(x.q.q)}\n${x.a == null ? "⏱ Javob berilmadi" : "❌ " + esc(x.q.o[x.a])}\n✅ ${esc(x.q.o[x.q.c])}\n💡 ${esc(x.q.e)}`).join("\n");
  text += `\n\n🏆 Natijalar ${human(quiz.closes)} dan keyin e’lon qilinadi. TOP-3 ga sertifikat va bepul sinov darsi!`;
  return show(env, chat, mid, text.slice(0, 4000));
}

async function onAnswer(env, cb, id, i, k) {
  const from = cb.from, chat = cb.message.chat.id, mid = cb.message.message_id;
  const quiz = await getJ(env, `quiz:${id}`);
  const att = await getJ(env, `att:${id}:${from.id}`);
  if (!quiz || !att || att.done || att.i !== i) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id }); return; }
  if (Date.now() - att.start > (quiz.limit_min || 15) * 60000) {
    await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "⏱ Vaqt tugadi" });
    att.timeout = true;
    return finish(env, from, chat, mid, quiz, att, "⏱ <b>Vaqt tugadi.</b> Javob berilmagan savollar hisobga olinmadi.");
  }
  const q = quiz.questions[i], ok = k === q.c;
  att.ans.push(k); att.i = i + 1;
  await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: ok ? "✅ To‘g‘ri!" : `❌ To‘g‘ri javob: ${q.o[q.c]}`.slice(0, 190) });
  if (att.i >= quiz.questions.length) return finish(env, from, chat, mid, quiz, att);
  await putJ(env, `att:${id}:${from.id}`, att, TTL);
  const [t, kb] = questionView(quiz, att.i, ok ? "✅ To‘g‘ri!" : `❌ Noto‘g‘ri. To‘g‘ri javob: <b>${esc(q.o[q.c])}</b>`);
  return show(env, chat, mid, t, kb);
}

// ---------- natijalar ----------
async function results(env, id) {
  const out = []; let cursor;
  do {
    const r = await env.KV.list({ prefix: `res:${id}:`, cursor });
    for (const k of r.keys) if (k.metadata) out.push({ uid: k.name.split(":")[2], ...k.metadata });
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out.sort((a, b) => b.score - a.score || a.time - b.time);
}
// ball: har bir to'g'ri javob quiz.point (masalan 2.5) ball
const pts = (quiz, n) => quiz.point ? `${+(n * quiz.point).toFixed(1)} ball` : `${n}/${quiz.questions.length}`;
const medal = (n) => ["🥇", "🥈", "🥉"][n] || `${n + 1}.`;
function resultsText(quiz, r, n = 10) {
  return `🏆 <b>${esc(quiz.title)} — natijalar</b>\n\n👥 Qatnashdi: ${r.length} nafar\n\n` +
    r.slice(0, n).map((x, i) => `${medal(i)} ${esc(shortName(x.name))} — ${pts(quiz, x.score)} (${fmtTime(x.time)})`).join("\n");
}
async function sendTop(env, chat) {
  const quiz = (await findQuiz(env, "active")) || (await findQuiz(env, "last"));
  if (!quiz) return send(env, chat, "Hozircha natijalar yo‘q.");
  const r = await results(env, quiz.id);
  if (!r.length) return send(env, chat, `<b>${esc(quiz.title)}</b>\nHozircha hech kim qatnashmagan.`);
  return send(env, chat, resultsText(quiz, r));
}

// ---------- yopilgan testlar yakuni (cron) ----------
async function wrapClosed(env) {
  const now = Date.now(), admins = String(env.ADMINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const minScore = Number(env.MIN_SCORE ?? 5);
  for (const id of await allQuizzes(env)) {
    const quiz = await getJ(env, `quiz:${id}`);
    if (!quiz || !quiz.closes || now < tash(quiz.closes) || now - tash(quiz.closes) > 3 * 86400e3) continue;
    if (await env.KV.get(`wrapped:${id}`)) continue;
    await env.KV.put(`wrapped:${id}`, "1", TTL);
    const r = await results(env, id);
    for (const [n, x] of r.slice(0, 3).entries()) {
      if (x.score < minScore) continue;
      await send(env, x.uid, `${medal(n)} <b>Tabriklaymiz, ${esc(x.name)}!</b>\n\n<b>${esc(quiz.title)}</b> testida <b>${n + 1}-o‘rinni</b> egalladingiz: ${pts(quiz, x.score)} (${fmtTime(x.time)}).\n\n🎓 Sertifikatingizni oling va 🎡 <b>sovg'a barabanini</b> aylantiring 👇`, { reply_markup: { inline_keyboard: [[{ text: "🎓 Sertifikat olish", callback_data: `cert:${id}` }]] } });
    }
    for (const a of admins) await send(env, a, r.length ? `📊 ${resultsText(quiz, r)}` : `📊 <b>${esc(quiz.title)}</b>: hech kim qatnashmadi.`);
  }
}


// ---------- YORDAMCHI: menyu, savol-javob, darsga yozilish (2-dekabr) ----------
// KV: kb (bot/kb.json), groups (bot/groups.json), lead:<ts>, fq:<admin_msg_id> -> uid
const BTN = { test: "📝 Test ishlash", enroll: "✍️ Darsga yozilish", courses: "📚 Kurslar",
  groups: "🕒 Guruhlar va vaqtlar", addr: "📍 Manzil va aloqa", ask: "❓ Savol berish", cert: "🎓 Sertifikat olish", invite: "🎁 Do'st taklif qil — sovg'a yut", about: "ℹ️ Biz haqimizda", level: "📊 Darajamni bilish" };
const MENU_KB = { keyboard: [[{ text: BTN.test }, { text: BTN.cert }], [{ text: BTN.enroll }, { text: BTN.courses }], [{ text: BTN.level }, { text: BTN.about }], [{ text: BTN.groups }, { text: BTN.addr }], [{ text: BTN.invite }], [{ text: BTN.ask }]], resize_keyboard: true, is_persistent: true };
// Lokatsiya (Google Maps: Uchtepa Academy)
const LOC = { latitude: 41.2892999, longitude: 69.1696822, title: "Registon — Uchtepa Academy",
  address: "Manzil: Uchtepa tumani, 22-mavze, 20A-uy.\nMo'ljal: Uchtepa Prokuraturasi, 238-maktab yaqinida" };
const sendLoc = (env, chat) => tg(env, "sendVenue", { chat_id: chat, ...LOC });
const FANLAR = ["🇬🇧 Ingliz tili", "➗ Matematika", "🇷🇺 Rus tili", "🧒 Bolalar uchun (Kids)"];
const norm = (t) => String(t || "").toLowerCase().replace(/[ʻʼ‘’`´]/g, "'").replace(/\s+/g, " ").trim();
const UNKNOWN_REPLY = (name) => `🤝 <b>Hurmatli ${esc(String(name || "").split(" ")[0] || "mehmon")}, savolingiz uchun katta rahmat!</b>\n\n` +
  "Bu savol bo'yicha menejerlarimiz sizga aniq va batafsil javob berishadi 😊\n\n" +
  "📞 <b>Telefon:</b> +998935512700\n\n✈️ <b>Telegram:</b> @UchtepaAcademyManager\n\n" +
  "📍 <b>Yoki markazimizga keling:</b> Uchtepa tumani, 22-mavze, 20A-uy (mo'ljal: Uchtepa tumani prokuraturasi, 238-maktab)\n\n" +
  "🕗 Har kuni 8:00 dan 22:00 gacha sizni kutamiz! Savolingizni menejerga ham yetkazdim 💬";
const admins = (env) => String(env.ADMINS || "").split(",").map(s => s.trim()).filter(Boolean);
const menu = (env, chat, text) => send(env, chat, text, { reply_markup: MENU_KB });

async function kbAnswer(env, text) {
  const kb = await getJ(env, "kb"); if (!kb) return null;
  const t = norm(text); let best = null, score = 0;
  for (const it of kb.items) {
    const sc = it.keys.reduce((a, k) => a + (t.includes(norm(k)) ? norm(k).length : 0), 0);
    if (sc > score) { score = sc; best = it; }
  }
  return best;
}
async function groupsText(env) {
  const g = await getJ(env, "groups");
  if (!g || !g.groups?.length) return "🕒 Guruhlar ro'yxati hozircha yangilanmoqda. 📞 +998935512700";
  const by = {};
  for (const x of g.groups) (by[x.fan] ||= []).push(x);
  const parts = Object.entries(by).map(([fan, xs]) => `<b>${esc(fan)}</b>\n` + xs.map(x =>
    `• ${esc(x.daraja ? x.daraja + " — " : "")}${esc(x.ustoz)}\n   ${esc(x.kunlar)}, ${esc(x.boshlanish)}–${esc(x.tugash)}`).join("\n"));
  return "🕒 <b>Qabul ochiq guruhlar</b> (bo'sh joylari bor):\n\n" + parts.join("\n\n") +
    "\n\n📅 Toq kunlar — Dushanba, Chorshanba, Juma\n📅 Juft kunlar — Seshanba, Payshanba, Shanba\n\n✍️ Yozilish uchun «Darsga yozilish» tugmasini bosing.";
}
async function forwardToAdmins(env, m, text, kind = "❓ Savol") {
  const u = await getJ(env, `user:${m.from.id}`);
  const who = `${esc(u?.name || m.from.first_name || "")}${m.from.username ? " @" + esc(m.from.username) : ""} (ID ${m.from.id})`;
  for (const a of admins(env)) {
    const r = await send(env, a, `${kind}\n\n${esc(text)}\n\n👤 ${who}\n\n↩️ Javob berish uchun shu xabarga <b>Reply</b> qilib yozing.`);
    if (r?.ok) await env.KV.put(`fq:${a}:${r.result.message_id}`, String(m.from.id), TTL);
  }
}
async function startEnroll(env, uid, chat) {
  const u = await getJ(env, `user:${uid}`); u.state = "enroll_fan"; await putJ(env, `user:${uid}`, u);
  return send(env, chat, "✍️ <b>Bepul sinov darsiga yozilish</b>\n\nQaysi fanga yozilmoqchisiz? 👇",
    { reply_markup: { keyboard: FANLAR.map(f => [{ text: f }]).concat([[{ text: "⬅️ Orqaga" }]]), resize_keyboard: true, one_time_keyboard: true } });
}
// true qaytarsa — xabar shu yerda ko'rib chiqildi
async function helpdesk(env, m) {
  const uid = m.from.id, chat = m.chat.id, text = (m.text || "").trim();
  // admin javobi (reply)
  if (isAdmin(env, uid) && m.reply_to_message) {
    const to = await env.KV.get(`fq:${uid}:${m.reply_to_message.message_id}`);
    if (to) {
      await send(env, to, `💬 <b>Registan Academy menejeri:</b>\n\n${esc(text || "")}`, { reply_markup: MENU_KB });
      await send(env, chat, "✅ Javob yuborildi."); return true;
    }
  }
  const u = await getJ(env, `user:${uid}`);
  if (text === "⬅️ Orqaga") { if (u) { u.state = null; await putJ(env, `user:${uid}`, u); } await menu(env, chat, "Asosiy menyu 👇"); return true; }
  if (u?.state === "enroll_fan") {
    if (!text) return true;
    u.state = "enroll_phone"; u.enroll_fan = text.slice(0, 60); await putJ(env, `user:${uid}`, u);
    await send(env, chat, "📞 Telefon raqamingizni yuboring — pastdagi tugmani bosing yoki raqamni yozing (masalan: 90 123 45 67).",
      { reply_markup: { keyboard: [[{ text: "📱 Raqamni yuborish", request_contact: true }], [{ text: "⬅️ Orqaga" }]], resize_keyboard: true, one_time_keyboard: true } });
    return true;
  }
  if (u?.state === "enroll_phone") {
    const phone = m.contact?.phone_number || (text.replace(/[^\d+]/g, "").length >= 9 ? text : null);
    if (!phone) { await send(env, chat, "Iltimos, telefon raqamingizni yuboring 📱"); return true; }
    u.state = null; u.phone = phone; await putJ(env, `user:${uid}`, u);
    await env.KV.put(`lead:${Date.now()}:${uid}`, JSON.stringify({ uid, name: u.name, username: m.from.username || null, phone, fan: u.enroll_fan, at: new Date().toISOString() }), TTL);
    const refBy = await env.KV.get(`ref:j:${uid}`), refU = refBy ? await getJ(env, `user:${refBy}`) : null;
    const refLine = refBy ? `\n🎁 Taklif qilgan: ${esc(refU?.name || "")}${refU?.username ? " @" + esc(refU.username) : ""} (ID ${refBy}) — o'qishni boshlasa 100 000 so'm bonus` : "";
    await forwardToAdmins(env, m, `Fan: ${u.enroll_fan}\nTelefon: ${phone}${refLine}`, "🆕 <b>YANGI ARIZA — bepul sinov darsi</b>");
    await menu(env, chat, "✅ <b>Rahmat! Arizangiz qabul qilindi.</b>\n\n📞 Menejerimiz tez orada siz bilan bog'lanadi va bepul sinov darsi vaqtini kelishadi.\n\n🎁 Birinchi dars bepul!");
    return true;
  }
  if (u?.state === "ask") {
    u.state = null; await putJ(env, `user:${uid}`, u);
    await forwardToAdmins(env, m, text || "(matnsiz xabar)");
    await menu(env, chat, "✅ Savolingiz menejerga yuborildi. Tez orada shu yerda javob olasiz 💬");
    return true;
  }
  if (text === BTN.test) return false; // test oqimi
  if (text === BTN.enroll) { await startEnroll(env, uid, chat); return true; }
  if (text === BTN.groups) { await menu(env, chat, await groupsText(env)); return true; }
  if (text === BTN.courses) { await coursesMenu(env, chat); return true; }
  if (text === BTN.about) { await aboutView(env, chat, null, ""); return true; }
  if (text === BTN.level) { await levelMenu(env, chat, null); return true; }
  if (text === BTN.addr) { const kb = await getJ(env, "kb"); await sendLoc(env, chat); await menu(env, chat, ["manzil", "ishvaqti", "aloqa"].map(id => kb.items.find(i => i.id === id).answer).join("\n\n")); return true; }
  if (text === BTN.invite || /taklif|reyting|do'st/.test(norm(text)) && norm(text).split(" ").length < 4) { await inviteFlow(env, m.from, chat); return true; }
  if (text === BTN.cert || /sertifikat|baraban|sovg'a|sovga|приз|сертификат/.test(norm(text))) { await certFlow(env, m.from, chat); return true; }
  if (text === BTN.ask) { u.state = "ask"; await putJ(env, `user:${uid}`, u); await send(env, chat, "❓ Savolingizni yozing — menejerimiz shu yerda javob beradi.", { reply_markup: { keyboard: [[{ text: "⬅️ Orqaga" }]], resize_keyboard: true } }); return true; }
  if (!text || text.startsWith("/")) return false;
  // erkin savol. Uzun/shaxsiy savol (6+ so'z) — bot javob beradi VA menejerga ham yuboradi.
  const long = norm(text).split(" ").length > 6;
  const also = long ? "\n\n👩‍💼 Savolingizni menejerga ham yubordim, aniq javobni shu yerda olasiz." : "\n\n💬 Boshqa savol bo'lsa, yozavering!";
  if (!long && /yozil|ro'yxat|ariza|qabul|запис/.test(norm(text))) { await startEnroll(env, uid, chat); return true; }
  if (/^test|test ishla|testga/.test(norm(text)) && !long) return false;
  if (/guruh|jadval|dars vaqti|qaysi kun|расписан/.test(norm(text))) {
    await menu(env, chat, (await groupsText(env)) + also);
    if (long) await forwardToAdmins(env, m, text);
    return true;
  }
  const it = await kbAnswer(env, text);
  if (it) {
    if (it.id === "manzil") await sendLoc(env, chat);
    await menu(env, chat, it.answer + also);
    if (long) await forwardToAdmins(env, m, text);
    else if (it.notify) await forwardToAdmins(env, m, text, "💰 Narx so'radi (qiziqish bildirdi)");
    return true;
  }
  await forwardToAdmins(env, m, text);
  await menu(env, chat, UNKNOWN_REPLY(u?.name || m.from.first_name));
  return true;
}


// ---------- ANTISPAM: kanal izohlari guruhi (2-dekabr) ----------
// Bot guruhda ADMIN bo'lishi kerak (Xabarlarni o'chirish + Foydalanuvchilarni bloklash).
const SPAM_RE = /kompensats|компенсац|hisobim(ga)?\s|kelib\s+tushdi|pul\s+tushdi|vplt|выплат|daromad|ishlab\s+top|pul\s+ishla|заработ|kripto|crypto|binance|invest|инвест|bonus|бонус|yutu[qg]|lotereya|лотере|казино|kazino|stavka|ставк|1xbet|mostbet|интим|18\+|onlyfans|sex|секс|tez\s+pul|oson\s+pul|ish\s+bor|работа\s+на\s+дому|kredit|кредит/i;
const MONEY_RE = /\d{1,3}([ .,]\d{3}){1,3}\s*(so['ʻ’`]?m|сум|sum|\$|usd)/i;
const LINK_RE = /(https?:\/\/|www\.|t\.me\/|\b[a-z0-9-]+\.(uz|com|ru|net|org|me|io|xyz|top|site|online|link|click)\b)/i;
async function isGroupAdmin(env, chat, uid) {
  const k = `adm:${chat}:${uid}`, c = await env.KV.get(k);
  if (c !== null) return c === "1";
  const r = await tg(env, "getChatMember", { chat_id: chat, user_id: uid });
  const ok = r?.ok && ["creator", "administrator"].includes(r.result.status);
  await env.KV.put(k, ok ? "1" : "0", { expirationTtl: 86400 });
  return ok;
}
async function antispam(env, m) {
  if (m.sender_chat) return;                 // kanalning o'z postlari yoki anonim admin
  if (!m.from) return;
  const chat = m.chat.id, uid = m.from.id;
  if (isAdmin(env, uid) || await isGroupAdmin(env, chat, uid)) return;
  const text = `${m.text || ""} ${m.caption || ""}`;
  const ents = [...(m.entities || []), ...(m.caption_entities || [])];
  const hasLink = LINK_RE.test(text) || ents.some(e => e.type === "url" || e.type === "text_link" || e.type === "mention" && /bot\b/i.test(text));
  const fwd = !!(m.forward_origin || m.forward_from || m.forward_from_chat);
  const spam = SPAM_RE.test(text) || MONEY_RE.test(text);
  if (!spam && !hasLink && !fwd) return commentReply(env, m, text.trim());
  await tg(env, "deleteMessage", { chat_id: chat, message_id: m.message_id });
  const who = `${esc([m.from.first_name, m.from.last_name].filter(Boolean).join(" "))}${m.from.username ? " @" + esc(m.from.username) : ""} (ID ${uid})`;
  let action = "🗑 Xabar o'chirildi";
  if (spam || (hasLink && fwd)) {
    await tg(env, "banChatMember", { chat_id: chat, user_id: uid, revoke_messages: true });
    action = "⛔️ Xabar o'chirildi va foydalanuvchi BLOKLANDI";
  }
  const why = [spam && "spam/firibgarlik so'zlari", hasLink && "havola", fwd && "boshqa joydan forward"].filter(Boolean).join(", ");
  for (const a of admins(env)) await send(env, a, `🛡 <b>Izohlarda himoya</b>\n\n${action}\n👤 ${who}\n🔎 Sabab: ${why}\n\n📝 ${esc(text.trim().slice(0, 300))}`);
}

// ---------- STAFF: ustozlar guruhi — dars boshlandi + davomat eslatmasi (22-dekabr) ----------
// Antispam/izohga javob FAQAT kanalning izohlar guruhida. Boshqa guruhlar KV grp:<id> ga yoziladi.
// STAFF guruhi: KV staff:chat (admin guruhda /staff yozadi yoki nomida "staff" bo'lsa avtomatik).
// Jadval: KV staff:tt = {updated, source, lessons:[{wd:[1..7] (1=Du), start:"HH:MM", end, teacher, group, tg?}]}
//   wd yo'q bo'lsa {date:"YYYY-MM-DD"} (EduTizim timetable dan kunlik). Cron har 5 daqiqada (*/5).
async function linkedChat(env) {
  let c = await env.KV.get("linked_chat");
  if (c === null) { const ch = await tg(env, "getChat", { chat_id: "@RegistanLC_Academy" }); c = String(ch.result?.linked_chat_id || ""); await env.KV.put("linked_chat", c, { expirationTtl: 86400 }); }
  return c;
}
async function onGroup(env, m) {
  const chat = String(m.chat.id);
  if (chat === await linkedChat(env)) return antispam(env, m);
  const k = `grp:${chat}`;
  if (!(await env.KV.get(k))) await putJ(env, k, { title: m.chat.title, type: m.chat.type, ts: new Date().toISOString() });
  const staff = await env.KV.get("staff:chat"), text = (m.text || "").trim().toLowerCase(), uid = m.from?.id;
  const cmd = text.split(/[\s@]/)[0];
  if (cmd === "/staff" && uid && (isAdmin(env, uid) || await isGroupAdmin(env, m.chat.id, uid))) {
    await env.KV.put("staff:chat", chat);
    return send(env, chat, "✅ Bu guruh <b>STAFF</b> sifatida ulandi.\n\n🔔 Har bir dars boshlanganda shu yerga xabar va davomat eslatmasi keladi.\n📋 Bugungi darslar: /bugun");
  }
  if (!staff && /staff/i.test(m.chat.title || "")) await env.KV.put("staff:chat", chat);
  if (m.from && !m.from.is_bot && chat === (staff || chat) && /staff/i.test(m.chat.title || "") || (m.from && staff === chat)) {
    const mk = `staffmem:${m.from.id}`;               // ustozlarni tanish uchun: ism + username (jadvaldagi "tg" ga qo'yiladi)
    if (!(await env.KV.get(mk))) await putJ(env, mk, { name: [m.from.first_name, m.from.last_name].filter(Boolean).join(" "), username: m.from.username || null, ts: new Date().toISOString() });
  }
  if (chat === (staff || ((/staff/i.test(m.chat.title || "")) ? chat : "")) && cmd === "/bugun") return send(env, chat, await staffToday(env));
}
function tashNow() { const d = new Date(Date.now() + 5 * 3600e3); return { date: d.toISOString().slice(0, 10), hm: d.toISOString().slice(11, 16), wd: d.getUTCDay() || 7, min: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
const hm2min = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
async function staffLessons(env, n) {
  const tt = await getJ(env, "staff:tt"); if (!tt?.lessons) return [];
  return tt.lessons.filter(l => l.date ? l.date === n.date : (l.wd || []).includes(n.wd)).sort((a, b) => hm2min(a.start) - hm2min(b.start));
}
async function staffToday(env) {
  const n = tashNow(), ls = await staffLessons(env, n);
  if (!ls.length) return "📋 Bugun jadvalda dars yo'q.";
  return "📋 <b>Bugungi darslar</b>\n\n" + ls.map(l => `⏰ ${l.start}${l.end ? "–" + l.end : ""} · ${esc(l.teacher)} · ${esc(l.group)}`).join("\n");
}
async function staffTick(env) {
  const chat = await env.KV.get("staff:chat"); if (!chat) return;
  const n = tashNow();
  for (const l of await staffLessons(env, n)) {
    const d = n.min - hm2min(l.start);
    if (d < 0 || d > 10) continue;                       // boshlangandan 0–10 daqiqa ichida, bir marta
    const key = `staffsent:${n.date}:${l.start}:${l.group}`;
    if (await env.KV.get(key)) continue;
    await env.KV.put(key, "1", { expirationTtl: 2 * 86400 });
    const who = l.tg ? ` ${esc(l.tg)}` : "";
    await send(env, chat, `🔔 <b>${esc(l.start)} — dars boshlandi</b>\n👨‍🏫 ${esc(l.teacher)}${who}\n📚 ${esc(l.group)}\n\n✅ Davomatni EduTizimda belgilashni unutmang!`);
  }
}

// ---------- SAYT BO'LIMLARI (3-dekabr) ----------
// KV "site" = bot/site.json (registanlc-academy-branch.netlify.app dan, egasi tuzatishlari bilan). Inline tugmalar faqat shaxsiy chatda.
const B = (text, data) => ({ text, callback_data: data });
const rows2 = (a) => a.reduce((r, x, i) => (i % 2 ? r[r.length - 1].push(x) : r.push([x]), r), []);
const ENR = [B("✍️ Bepul darsga yozilish", "enr")];
async function coursesMenu(env, chat, msgId) {
  const S = await getJ(env, "site");
  return show(env, chat, msgId, "📚 <b>KURSLARIMIZ</b>\n\nHar guruhda 2 ta ustoz · haftasiga 6 kun · darsliklar bepul · birinchi dars BEPUL 🎁\n\nFanni tanlang 👇",
    rows2(S.fanlar.map(f => B(f.nom, `k:${f.id}`))).concat([ENR]));
}
function teacherCard(t) {
  return `👤 <b>${esc(t.ism)}</b>\n${esc(t.rol || "")}${t.tajriba ? ` · ${esc(t.tajriba)} yil tajriba` : ""}${t.belgi?.length ? "\n🏅 " + t.belgi.map(esc).join(" · ") : ""}`;
}
async function courseView(env, chat, msgId, id, part) {
  const S = await getJ(env, "site"), f = S.fanlar.find(x => x.id === id); if (!f) return coursesMenu(env, chat, msgId);
  let t = `${f.nom.split(" ")[0]} <b>${esc(f.nom.split(" ").slice(1).join(" ").toUpperCase())}</b>\n\n`;
  if (!part) {
    if (f.qisqa) t += `${esc(f.qisqa)}\n\n`;
    t += f.asos.map(a => `✅ ${esc(a)}`).join("\n") + (f.chips.length ? `\n\n🏷 ${f.chips.map(esc).join(" · ")}` : "") + "\n\n🎁 <b>Birinchi dars — bepul!</b>";
  } else if (part === "k") {
    const k = f.kurs; t += `${esc(k.lead)}\n\n<b>👥 Kimlar uchun:</b>\n` + k.kimlar.map(([a, b]) => `▫️ <b>${esc(a)}</b> — ${esc(b)}`).join("\n");
    if (k.bosqich) t += `\n\n<b>📈 Bosqichlar</b> (${esc(k.bosqichIzoh || "")}):\n` + k.bosqich.map(([a, b]) => `• ${esc(a)} — ${esc(b)}`).join("\n");
    t += "\n\n<b>📌 O'qish tizimi:</b>\n" + k.band.map(b => `✔️ ${esc(b)}`).join("\n");
  } else if (part === "d") {
    t += `📚 ${esc(f.darslik.lead)}` + (f.darslik.kitob?.length ? "\n\n" + f.darslik.kitob.map(b => `📗 ${esc(b)}`).join("\n") : "");
  } else if (part === "u") {
    t += "👩‍🏫 <b>Ustozlarimiz</b>\n\n" + f.ustoz.map(u => S.ustozlar[u]).filter(Boolean).map(teacherCard).join("\n\n");
  } else if (part === "s") {
    t += "❓ <b>Ko'p beriladigan savollar</b>\n\n" + f.savol.map(([q, a]) => `<b>— ${esc(q)}</b>\n${esc(a)}`).join("\n\n");
  }
  const kb = [];
  const parts = [f.kurs && B("📖 Kurs haqida", `k:${id}:k`), f.darslik && B("📚 Darsliklar", `k:${id}:d`), f.ustoz?.length && B("👩‍🏫 Ustozlar", `k:${id}:u`), f.savol?.length && B("❓ Savollar", `k:${id}:s`)].filter(Boolean)
    .filter(b => b.callback_data !== `k:${id}:${part}`);
  if (part) parts.unshift(B("🏠 Umumiy", `k:${id}`));
  kb.push(...rows2(parts));
  if (f.test) kb.push([B("📊 Darajamni bilish (test)", `lt:${id}:s`)]);
  kb.push(ENR, [B("⬅️ Barcha kurslar", "k:")]);
  return show(env, chat, msgId, t, kb);
}
const ABOUT = [["nega", "⭐ Nega Registon?"], ["tarix", "🏛 Biz haqimizda"], ["prez", "🇺🇿 Prezident tashrifi"], ["natija", "🏆 Natijalar"],
  ["ustoz", "👩‍🏫 Ustozlar"], ["qadam", "🚀 Qanday boshlash?"], ["faq", "❓ Savol-javob"], ["aloqa", "📍 Manzil va aloqa"]];
async function aboutView(env, chat, msgId, sec) {
  const S = await getJ(env, "site"); let t;
  if (!sec) t = "🧡 <b>REGISTON — UCHTEPA ACADEMY</b>\n\n" + S.tarix.raqam.join(" · ") + "\n\n" + esc(S.tarix.maqsad) + "\n\nBo'limni tanlang 👇";
  else if (sec === "nega") t = "⭐ <b>NEGA REGISTONNI TANLASHADI?</b>\n\n" + S.nega.map(([a, b]) => `<b>${esc(a)}</b>\n${esc(b)}`).join("\n\n");
  else if (sec === "tarix") t = "🏛 <b>BIZ HAQIMIZDA</b>\n\n" + esc(S.tarix.lead) + "\n\n" + S.tarix.raqam.join("\n") + "\n\n" + S.tarix.yil.map(([y, a, b]) => `📍 <b>${y} — ${esc(a)}</b>\n${esc(b)}`).join("\n\n") + "\n\n🎯 <b>" + esc(S.tarix.maqsad) + "</b>";
  else if (sec === "prez") t = "🇺🇿 <b>PREZIDENTIMIZ FILIALIMIZDA</b>\n\n" + esc(S.prezident);
  else if (sec === "natija") t = "🏆 <b>NATIJALARIMIZ</b>\n\n📜 " + esc(S.natija.tarmoq) + "\n\n🥇 " + esc(S.natija.oylik) + "\n\n📝 Har hafta kanalimizda bepul testlar: TOP-3 ga sertifikat, sovg'a va BEPUL DARS!";
  else if (sec === "ustoz") t = "👩‍🏫 <b>USTOZLARIMIZ</b>\n\nHar guruhda 2 ta ustoz: asosiy va yordamchi ustoz.\n\n" + Object.values(S.ustozlar).map(teacherCard).join("\n\n");
  else if (sec === "qadam") t = "🚀 <b>BIRINCHI DARSGACHA 3 QADAM</b>\n\n" + S.qadam.map(([a, b]) => `<b>${esc(a)}</b>\n${esc(b)}`).join("\n\n") + "\n\n💳 " + esc(S.qadam_izoh);
  else if (sec === "faq") t = "❓ <b>KO'P BERILADIGAN SAVOLLAR</b>\n\n" + S.savollar.map(([q, a]) => `<b>— ${esc(q)}</b>\n${esc(a)}`).join("\n\n");
  else if (sec === "aloqa") { await sendLoc(env, chat); t = "📍 <b>Registon — Uchtepa Academy</b>\nManzil: Uchtepa tumani, 22-mavze, 20A-uy.\nMo'ljal: Uchtepa Prokuraturasi, 238-maktab yaqinida\n\n🕗 Har kuni 8:00 dan 22:00 gacha\n📞 +998935512700\n✈️ @UchtepaAcademyManager"; msgId = null; }
  const kb = rows2(ABOUT.filter(([k]) => k !== sec).map(([k, n]) => B(n, `i:${k}`)));
  if (sec) kb.push([B("🏠 Bosh sahifa", "i:")]);
  kb.push([B("📚 Kurslar", "k:")], ENR);
  return show(env, chat, msgId, t, kb);
}
// Daraja testi (saytdagi bilan bir xil savollar). KV lt:<uid> = {id, i, sc}
async function levelMenu(env, chat, msgId) {
  const S = await getJ(env, "site");
  return show(env, chat, msgId, "📊 <b>DARAJANGIZNI BILIB OLING</b>\n\nQisqa test — bir necha daqiqa. Natijada taxminiy darajangiz va sizga mos guruh chiqadi. Aniq darajani markazdagi bepul kirish imtihoni ko'rsatadi.\n\nFanni tanlang 👇",
    rows2(S.fanlar.filter(f => f.test).map(f => B(f.nom, `lt:${f.id}:s`))));
}
async function levelStep(env, cb, data) {
  const [, id, a, b] = data.split(":"), uid = cb.from.id, chat = cb.message.chat.id, mid = cb.message.message_id;
  const S = await getJ(env, "site"), T = S.testlar[id], f = S.fanlar.find(x => x.id === id);
  if (!T) return levelMenu(env, chat, mid);
  let st = await getJ(env, `lt:${uid}`), note = "";
  if (a === "s" || !st || st.id !== id) st = { id, i: 0, sc: 0 };
  else {
    const i = Number(a), k = Number(b); if (i !== st.i) return;                    // eski tugma
    const q = T.savollar[i], ok = q[2] === k; if (ok) st.sc++;
    note = (ok ? "✅ To'g'ri!" : `❌ To'g'ri javob: <b>${esc(q[1][q[2]])}</b>`) + (q[3] ? ` <i>${esc(q[3])}</i>` : "") + "\n\n";
    st.i++;
  }
  await putJ(env, `lt:${uid}`, st);
  const n = T.savollar.length;
  if (st.i < n) {
    const q = T.savollar[st.i];
    return show(env, chat, mid, `${note}📊 <b>${esc(f.nom)}</b> · ${st.i + 1}/${n}\n\n<b>${esc(q[0])}</b>`, q[1].map((o, k) => [B(o, `lt:${id}:${st.i}:${k}`)]));
  }
  const r = T.natija.find(([lo, hi]) => st.sc >= lo && st.sc <= hi) || T.natija[T.natija.length - 1];
  await env.KV.delete(`lt:${uid}`);
  for (const ad of admins(env)) await send(env, ad, `📊 <b>Daraja testi</b>: ${esc(cb.from.first_name || "")}${cb.from.username ? " @" + esc(cb.from.username) : ""} (<code>${uid}</code>)\n${esc(f.nom)}: <b>${esc(r[2])}</b> — ${st.sc}/${n}`);
  return show(env, chat, mid, `${note}🎉 <b>Test tugadi!</b>\n\n${esc(f.nom)}: <b>${st.sc}/${n}</b>\n\n🏅 Darajangiz: <b>${esc(r[2])} — ${esc(r[3])}</b>\n\n💡 ${esc(r[4])}\n\n🎁 Aniq darajani bilish uchun <b>bepul kirish imtihoni va birinchi bepul darsga</b> yoziling!`,
    [ENR, [B("📖 Kurs haqida", `k:${id}`), B("🔁 Qayta ishlash", `lt:${id}:s`)]]);
}

// ---------- IZOHLARGA JAVOB (3-dekabr) ----------
// Bot izohlar guruhida admin bo'lsa: har izohga reaksiya, savollarga qisqa javob (kb.json), noma'lum savol — menejerga.
const QWORDS = /\?|qancha|narx|qayer|manzil|qachon|qanday|yozil|ro'yxat|bormi|necha|kurs|guruh|сколько|где|когда|как/;
async function commentReply(env, m, text) {
  if (!text || !m.reply_to_message) return;               // faqat kanal posti ostidagi izohlar
  const t = norm(text);
  await tg(env, "setMessageReaction", { chat_id: m.chat.id, message_id: m.message_id, reaction: [{ type: "emoji", emoji: QWORDS.test(t) ? "👍" : "❤" }] });
  if (!QWORDS.test(t) || t.split(" ").length < 2) return;
  const key = `cr:${m.from.id}:${new Date().toISOString().slice(0, 10)}`;
  const n = Number(await env.KV.get(key) || 0); if (n >= 3) return;  // bir kishiga kuniga ko'pi bilan 3 javob
  await env.KV.put(key, String(n + 1), { expirationTtl: 86400 });
  const it = await kbAnswer(env, text), first = esc(String(m.from.first_name || "").split(" ")[0]), name = esc(m.from.first_name || "");
  const hi = `Assalomu alaykum${first ? ", hurmatli <b>" + first + "</b>" : ""}! 😊\nSavolingiz uchun katta rahmat 🤝\n\n`;
  const body = it ? it.answer : "Bu savol bo'yicha menejerlarimiz sizga aniq va batafsil javob berishadi:\n📞 +998935512700\n✈️ @UchtepaAcademyManager";
  const bye = "\n\n🧡 Sizni Registon — Uchtepa Academy'da kutib qolamiz! Yana savollar bo'lsa, bemalol yozing.\n🤖 Batafsil: @RegistanAcademyYordamchiBot";
  await send(env, m.chat.id, hi + body + bye, { reply_parameters: { message_id: m.message_id } });
  if (it?.id === "manzil" || /qayer|manzil|lokats|joylash|где|адрес/.test(t))
    await tg(env, "sendVenue", { chat_id: m.chat.id, ...LOC, reply_parameters: { message_id: m.message_id } });
  if (!it || it.notify) for (const a of admins(env)) await send(env, a, `💬 <b>Izohda savol</b> (${name}${m.from.username ? " @" + esc(m.from.username) : ""}):\n\n${esc(text.slice(0, 400))}`);
}

// ---------- DO'ST TAKLIF QIL O'YINI (3-dekabr) ----------
// Bot kanalda admin (Invite users) bo'lishi va webhook allowed_updates da chat_member bo'lishi shart (/setup).
// KV: ref:link:<uid> = shaxsiy havola, ref:by:<link> = uid, ref:j:<yangi_uid> = taklif qilgan uid, refc:<uid> (metadata {n,name}),
//     ref:contest = {"title","ends","prizes":[".."]} — egasi tasdiqlagan shartlar (bo'lmasa umumiy matn).
const CHANNEL = "@RegistanLC_Academy";
async function refBoard(env) {
  const out = []; let cursor;
  do { const r = await env.KV.list({ prefix: "refc:", cursor });
    for (const k of r.keys) if (k.metadata?.n > 0) out.push({ uid: k.name.slice(5), ...k.metadata });
    cursor = r.list_complete ? null : r.cursor; } while (cursor);
  return out.sort((a, b) => b.n - a.n);
}
async function inviteFlow(env, from, chat) {
  const uid = String(from.id);
  let link = await env.KV.get(`ref:link:${uid}`);
  if (!link) {
    const r = await tg(env, "createChatInviteLink", { chat_id: CHANNEL, name: `ref ${uid}` });
    if (!r.ok) { for (const a of admins(env)) await send(env, a, `⚠️ Do'st taklif o'yini: havola yaratilmadi (${esc(r.description || "")}). Botni kanalga admin qiling (Invite users huquqi).`);
      return menu(env, chat, "🎁 «Do'st taklif qil» o'yini tez orada boshlanadi! Kuzatib boring 😊"); }
    link = r.result.invite_link; await env.KV.put(`ref:link:${uid}`, link); await env.KV.put(`ref:by:${link}`, uid);
  }
  const c = await getJ(env, "ref:contest"), board = await refBoard(env), me = board.findIndex(x => x.uid === uid), mine = me >= 0 ? board[me].n : 0;
  const top = board.slice(0, 5).map((x, i) => `${medal(i)} ${esc(shortName(x.name))} — ${x.n} ta`).join("\n") || "Hali hech kim yo'q — birinchi bo'ling! 🚀";
  const rules = c ? `🏆 <b>${esc(c.title)}</b>${c.ends ? `\n📅 Tugaydi: ${esc(c.ends)}` : ""}\n\n🎁 ${c.prizes.map(esc).join("\n\n🎁 ")}` : "🏆 Eng ko'p do'st taklif qilganlar sovrin oladi — sovrinlar kanalda e'lon qilinadi!";
  return menu(env, chat, `🎁 <b>DO'ST TAKLIF QIL — SOVG'A YUT!</b>\n\n${rules}\n\n🔗 <b>Kanalga taklif havolangiz:</b>\n${link}\n\n✍️ <b>Darsga yozilish havolangiz:</b>\nhttps://t.me/RegistanAcademyYordamchiBot?start=ref_${uid}\n\nHavolalarni do'stlaringizga yuboring 🔥 Do'stingiz markazga kelganda <b>sizning ismingizni aytsin</b> — bonus sizga yoziladi!\n\n👥 Siz taklif qilganlar: <b>${mine}</b> ta${me >= 0 ? ` (${me + 1}-o'rin)` : ""}\n\n📊 <b>Reyting:</b>\n${top}`);
}
async function onChatMember(env, u) {
  const ch = await env.KV.get("ref:chid") || (await tg(env, "getChat", { chat_id: CHANNEL })).result?.id;
  if (!ch || String(u.chat.id) !== String(ch)) return; await env.KV.put("ref:chid", String(ch));
  const user = u.new_chat_member.user, nid = String(user.id), st = u.new_chat_member.status, was = u.old_chat_member.status;
  const joined = ["member", "restricted"].includes(st) && ["left", "kicked"].includes(was), left = ["left", "kicked"].includes(st) && ["member", "restricted"].includes(was);
  if (joined && u.invite_link) {
    const by = await env.KV.get(`ref:by:${u.invite_link.invite_link}`);
    if (!by || by === nid || user.is_bot || await env.KV.get(`ref:j:${nid}`)) return;   // o'zini, botni, qayta kirganni sanamaymiz
    await env.KV.put(`ref:j:${nid}`, by);
    const k = await env.KV.getWithMetadata(`refc:${by}`), owner = await getJ(env, `user:${by}`);
    const n = (k.metadata?.n || 0) + 1; await env.KV.put(`refc:${by}`, "", { metadata: { n, name: owner?.name || "O'quvchi" } });
    await send(env, by, `🎉 Do'stingiz <b>${esc(user.first_name || "")}</b> kanalga qo'shildi! Sizda endi <b>${n}</b> ta taklif. Davom eting! 🔥`);
  } else if (left) {
    const by = await env.KV.get(`ref:j:${nid}`); if (!by) return;
    await env.KV.delete(`ref:j:${nid}`);
    const k = await env.KV.getWithMetadata(`refc:${by}`); const n = Math.max(0, (k.metadata?.n || 1) - 1);
    await env.KV.put(`refc:${by}`, "", { metadata: { ...(k.metadata || {}), n } });     // chiqib ketgan do'st sanalmaydi
  }
}

// ---------- SERTIFIKAT + BARABAN (2-dekabr) ----------
// KV: top:<qid> = [uid,...] (results.py yozadi), cert:<qid>:<uid> = JPG, prize:<qid>:<uid> = {prize,code,at,name},
//     wheel:<k> = GIF (bot/wheel/prize_<k>.gif), wheelfid:<k> = Telegram file_id, prizes = [{name,w}] (ixtiyoriy)
// 21-dekabr (egasi): 9 segment (bloknot olib tashlandi) — 50 000 vaucher 2 ta, 100 000 vaucher 1 ta; har segment teng ehtimol (w=1)
const V50 = "50 000 so'mlik vaucher";
const PRIZES = [ // tartib bot/wheel/make_wheel.py dagi P bilan bir xil bo'lishi shart (segmentlar)
  { name: V50, w: 1 }, { name: "Matematika kitoblar to'plami", w: 1 },
  { name: "100 000 so'mlik vaucher", w: 1 }, { name: "Ingliz tili kitoblar to'plami", w: 1 }, { name: "UNO kartasi", w: 1 },
  { name: V50, w: 1 }, { name: "Coffee va shirinlik", w: 1 }, { name: "Mafia kartasi", w: 1 }, { name: "Maxsus sovg'a", w: 1 } ];
// MAXSUS SOVG'A (egasi, 21-dek): 3 ta bir xil quti, bola bittasini tanlaydi; ichidagini SERVER tanlaydi (teng ehtimol)
const MAXSUS = "Maxsus sovg'a";
const SUBS = ["50 000 so'm pul", "1 oylik Telegram Premium", "Koptok"];
async function pickSub(env) { const l = (await getJ(env, "subprizes")) || SUBS; return { l, i: Math.floor(Math.random() * l.length) }; }
async function pickPrize(env) {
  const list = (await getJ(env, "prizes")) || PRIZES;
  let x = Math.random() * list.reduce((a, p) => a + p.w, 0), k = 0;
  while (k < list.length - 1 && (x -= list[k].w) >= 0) k++;
  return { list, k };
}
async function sendWheel(env, chat, k) {
  const fid = await env.KV.get(`wheelfid:${k}`);
  if (fid) return tg(env, "sendAnimation", { chat_id: chat, animation: fid });
  const gif = await env.KV.get(`wheel:${k}`, "arrayBuffer");
  if (gif) { const r = await sendFile(env, "sendAnimation", "animation", chat, gif, "baraban.gif", "image/gif");
    const f = r.result?.animation?.file_id || r.result?.document?.file_id; if (f) await env.KV.put(`wheelfid:${k}`, f); }
}
// Admin sinovi (/baraban): istalgancha aylantiradi, hech narsa yozilmaydi, kod berilmaydi, adminlarga xabar ketmaydi
const testKb = { reply_markup: { inline_keyboard: [[{ text: "🎡 Sinov: Mini App baraban", web_app: { url: "https://registan-test-bot.registan-academy.workers.dev/wheel?test=1" } }], [{ text: "🎞 Sinov: eski GIF", callback_data: "tspin" }]] } };
async function testSpin(env, cb) {
  const chat = cb.message.chat.id;
  if (!isAdmin(env, cb.from.id)) return tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "Faqat adminlar uchun.", show_alert: true });
  await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "🎡 Aylanmoqda..." });
  const { list, k } = await pickPrize(env);
  await sendWheel(env, chat, k);
  await new Promise(r => setTimeout(r, 3500));
  return send(env, chat, `🧪 <b>SINOV</b> — tushgan sovg'a: <b>${esc(list[k].name)}</b> (segment ${k + 1}/${list.length})\n\nBu sinov: sovg'a yozilmaydi, kod berilmaydi.`, testKb);
}
async function topOf(env, quiz) {
  const t = await getJ(env, `top:${quiz.id}`); if (t) return t.map(String);
  const minScore = Number(env.MIN_SCORE ?? 5);
  return (await results(env, quiz.id)).filter(x => x.score >= minScore).slice(0, 3).map(x => String(x.uid));
}
async function sendFile(env, method, field, chat, bytes, name, type, extra = {}) {
  const fd = new FormData(); fd.append("chat_id", String(chat));
  for (const [k, v] of Object.entries(extra)) fd.append(k, typeof v === "string" ? v : JSON.stringify(v));
  fd.append(field, new Blob([bytes], { type }), name);
  return (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: "POST", body: fd })).json();
}
const prizeText = (p, quiz) => `🎁 <b>Sovg'angiz: ${esc(p.prize)}</b>\n\n📚 <b>+ BEPUL DARS</b> — TOP-3 uchun qo'shimcha sovg'a! Menejerimiz vaqtini siz bilan kelishadi.\n\n🔖 Kod: <code>${p.code}</code>\n🧪 ${esc(quiz.title)}\n\n` +
  `📍 Sovg'ani <b>markazimizdan olib keting</b> — administratorga shu kodni ko'rsating.\n🕗 Har kuni 8:00–22:00 · 📞 +998935512700`;
async function certFlow(env, from, chat) {
  const now = Date.now(), uid = String(from.id);
  const ids = (await allQuizzes(env)).reverse();
  for (const id of ids) {
    if (!(await env.KV.getWithMetadata(`res:${id}:${uid}`)).metadata) continue;
    const quiz = await getJ(env, `quiz:${id}`); if (!quiz?.closes) continue;
    if (now < tash(quiz.closes)) return menu(env, chat, `⏳ <b>${esc(quiz.title)}</b> natijalari <b>${human(quiz.closes)}</b> da e'lon qilinadi.\n\n🎓 Shundan keyin shu tugmani yana bosing — TOP-3 ga sertifikat va 🎡 sovg'a barabani!`);
    if (now - tash(quiz.closes) > 14 * 86400e3) break;
    const top = await topOf(env, quiz), place = top.indexOf(uid);
    if (place < 0) {
      const r = await results(env, id), me = r.findIndex(x => String(x.uid) === uid);
      return menu(env, chat, `📊 <b>${esc(quiz.title)}</b>\n\nSizning o'rningiz: <b>${me + 1}</b> / ${r.length} · ${pts(quiz, r[me].score)}\n\n🎓 Sertifikat va 🎡 baraban faqat <b>TOP-3</b> uchun. Keyingi testda albatta omad kulib boqadi! 💪`);
    }
    const img = await env.KV.get(`cert:${id}:${uid}`, "arrayBuffer");
    const cap = `${medal(place)} <b>Tabriklaymiz! ${esc(quiz.title)} — ${place + 1}-o'rin</b>\n\n🎓 Registon sertifikatingiz tayyor!\n📚 Sovg'a: <b>BEPUL DARS</b> + 🎡 baraban sovg'asi!`;
    if (img) await sendFile(env, "sendDocument", "document", chat, img, `Sertifikat_${place + 1}-orin.jpg`, "image/jpeg", { caption: cap, parse_mode: "HTML" });
    else await send(env, chat, cap.replace("tayyor!", "tayyorlanmoqda — administrator tez orada yuboradi."));
    const got = await getJ(env, `prize:${id}:${uid}`);
    if (got?.pending) return send(env, chat, "🎁 Sizga <b>MAXSUS SOVG'A</b> tushgan! 3 ta qutidan birini tanlang 👇", { reply_markup: { inline_keyboard: [[wheelBtn(id, "🎁 Qutini tanlash")]] } });
    if (got) return menu(env, chat, prizeText(got, quiz));
    return send(env, chat, "🎡 <b>Sovg'a barabani!</b>\n\nSiz TOP-3 dasiz — barabanni bir marta aylantirish huquqingiz bor. Tushgan sovg'ani markazdan olib ketasiz 🎁",
      { reply_markup: { inline_keyboard: [[wheelBtn(id)]] } });
  }
  return menu(env, chat, "🎓 Sertifikat haftalik test <b>TOP-3</b> g'oliblariga beriladi.\n\nSiz yaqinda testda qatnashmagansiz. 📝 «Test ishlash» tugmasini bosing — omad! 🍀");
}
// Natija SERVERDA aniqlanadi (Mini App ham, eski GIF tugmasi ham shu funksiyadan foydalanadi)
async function spinCore(env, from, id, boxes = false) {
  const uid = String(from.id);
  const quiz = await getJ(env, `quiz:${id}`);
  if (!quiz || Date.now() < tash(quiz.closes) || !(await topOf(env, quiz)).includes(uid)) return { err: "Baraban faqat TOP-3 g'oliblari uchun." };
  const got = await getJ(env, `prize:${id}:${uid}`);
  if (got) return { p: got, quiz, already: true };
  const { list, k } = await pickPrize(env);
  const u = await getJ(env, `user:${uid}`);
  const p = { prize: list[k].name, k, code: `R${id.slice(4)}-${uid.slice(-4)}`, at: new Date().toISOString(), name: u?.name || from.first_name };
  if (p.prize === MAXSUS) {
    if (boxes) p.pending = true;                       // Mini App: bola qutini o'zi tanlaydi
    else { const { l, i } = await pickSub(env); p.sub = l[i]; p.prize = `${MAXSUS}: ${l[i]}`; }  // GIF zaxira: darhol
  }
  await putJ(env, `prize:${id}:${uid}`, p, { expirationTtl: 60 * 86400 });
  return { p, quiz };
}
async function afterSpin(env, from, chat, p, quiz) {
  await menu(env, chat, "🎉🎉🎉\n\n" + prizeText(p, quiz));
  const un = from.username ? ` @${from.username}` : "";
  for (const a of admins(env)) await send(env, a, `🎡 <b>Baraban:</b> ${esc(p.name)}${un} (<code>${from.id}</code>)\n🧪 ${esc(quiz.title)}\n🎁 <b>${esc(p.prize)}</b> + 📚 bepul dars · kod <code>${p.code}</code>\n\n👉 Bepul dars vaqtini kelishish uchun bog'laning.`);
}
async function spin(env, cb, id) { // eski xabarlardagi GIF tugmasi (zaxira)
  const chat = cb.message.chat.id, r = await spinCore(env, cb.from, id);
  if (r.err) return tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: r.err, show_alert: true });
  if (r.already) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "Siz barabanni aylantirgansiz 🙂" }); return menu(env, chat, prizeText(r.p, r.quiz)); }
  await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "🎡 Aylanmoqda..." });
  await tg(env, "editMessageReplyMarkup", { chat_id: chat, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
  await sendWheel(env, chat, r.p.k);
  await new Promise(r => setTimeout(r, 3500));
  await afterSpin(env, cb.from, chat, r.p, r.quiz);
}

// ---------- MINI APP BARABAN (21-dekabr) ----------
// Tugma: web_app -> ORIGIN/wheel?q=<quiz> (yoki ?test=1 adminlar uchun). Sahifa /api/wheel ga Telegram initData yuboradi,
// server imzoni BOT_TOKEN bilan tekshiradi, sovg'ani O'ZI tanlaydi; sahifa faqat shu segmentga aylantirib ko'rsatadi.
const ORIGIN = "https://registan-test-bot.registan-academy.workers.dev";
const wheelBtn = (id, text = "🎡 Barabanni aylantirish") => ({ text, web_app: { url: `${ORIGIN}/wheel?q=${id}` } });
async function verifyInit(env, initData) {
  const p = new URLSearchParams(initData || ""), hash = p.get("hash"); if (!hash) return null;
  p.delete("hash");
  const dcs = [...p.entries()].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("\n");
  const enc = new TextEncoder(), H = { name: "HMAC", hash: "SHA-256" };
  const k1 = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), H, false, ["sign"]);
  const sec = await crypto.subtle.sign("HMAC", k1, enc.encode(env.BOT_TOKEN));
  const k2 = await crypto.subtle.importKey("raw", sec, H, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k2, enc.encode(dcs)))].map(b => b.toString(16).padStart(2, "0")).join("");
  if (sig !== hash || Date.now() / 1000 - Number(p.get("auth_date") || 0) > 86400) return null;
  try { return JSON.parse(p.get("user")); } catch { return null; }
}
async function wheelApi(req, env, ctx) {
  const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json; charset=utf-8" } });
  const b = await req.json().catch(() => ({}));
  const list = (await getJ(env, "prizes")) || PRIZES, prizes = list.map(x => x.name);
  const from = await verifyInit(env, b.initData);
  if (!from) return J({ ok: false, prizes, msg: "Barabanni Telegram ichida, bot tugmasi orqali oching." });
  if (b.test) {
    if (!isAdmin(env, from.id)) return J({ ok: false, prizes, msg: "Sinov rejimi faqat adminlar uchun." });
    if (b.act === "pick") { const { l, i } = await pickSub(env); return J({ ok: true, prizes, state: "opened", test: true, sub: l[i], others: l.filter((_, j) => j !== i), prize: `${MAXSUS}: ${l[i]}` }); }
    if (b.act !== "spin") return J({ ok: true, prizes, state: "ready", test: true });
    const { k } = await pickPrize(env);
    return J({ ok: true, prizes, state: list[k].name === MAXSUS ? "pick" : "spun", test: true, k, prize: list[k].name });
  }
  const id = String(b.q || "").replace(/[^0-9]/g, "");
  const quiz = await getJ(env, `quiz:${id}`), uid = String(from.id);
  if (!quiz || Date.now() < tash(quiz.closes) || !(await topOf(env, quiz)).includes(uid))
    return J({ ok: false, prizes, msg: "Baraban faqat haftalik test TOP-3 g'oliblari uchun 🏆" });
  const got = await getJ(env, `prize:${id}:${uid}`);
  if (got?.pending) {
    if (b.act !== "pick") return J({ ok: true, prizes, state: "pick", k: got.k, prize: got.prize });
    const { l, i } = await pickSub(env);
    Object.assign(got, { sub: l[i], prize: `${MAXSUS}: ${l[i]}`, box: Number(b.box) || 0, pending: false });
    await putJ(env, `prize:${id}:${uid}`, got, { expirationTtl: 60 * 86400 });
    ctx.waitUntil(new Promise(z => setTimeout(z, 4500)).then(() => afterSpin(env, from, uid, got, quiz)));
    return J({ ok: true, prizes, state: "opened", k: got.k, sub: l[i], others: l.filter((_, j) => j !== i), prize: got.prize, code: got.code });
  }
  if (got) return J({ ok: true, prizes, state: "done", k: got.k, prize: got.prize, code: got.code });
  if (b.act !== "spin") return J({ ok: true, prizes, state: "ready" });
  const r = await spinCore(env, from, id, true);
  if (r.err) return J({ ok: false, prizes, msg: r.err });
  if (r.already) return J({ ok: true, prizes, state: "done", k: r.p.k, prize: r.p.prize, code: r.p.code });
  if (r.p.pending) return J({ ok: true, prizes, state: "pick", k: r.p.k, prize: r.p.prize });
  ctx.waitUntil(new Promise(z => setTimeout(z, 7000)).then(() => afterSpin(env, from, uid, r.p, r.quiz)));  // animatsiya tugagach chatga
  return J({ ok: true, prizes, state: "spun", k: r.p.k, prize: r.p.prize, code: r.p.code });
}
const WHEEL_HTML = `<!doctype html><html lang="uz"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Sovg'a barabani</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;800;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
body{min-height:100vh;background:radial-gradient(circle at 50% 30%,#FF8A3D 0,#EA5A0C 45%,#9A3507 100%);color:#fff;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;padding:18px 16px 28px;overflow-x:hidden}
.logo{align-self:flex-start;font-weight:900;font-size:20px;letter-spacing:.02em;line-height:1}.logo small{display:block;font-size:9px;letter-spacing:.32em;font-weight:800;opacity:.9;margin-top:3px}
h1{margin-top:16px;font-weight:900;font-size:clamp(30px,9vw,42px);letter-spacing:-.03em;text-align:center;line-height:.95;text-transform:uppercase}
#sub{margin-top:8px;font-weight:600;font-size:15px;text-align:center;opacity:.95;min-height:20px}
.wrap{position:relative;width:min(88vw,400px);aspect-ratio:1;margin-top:20px}
.wrap canvas{width:100%;height:100%;border-radius:50%;box-shadow:0 22px 60px rgba(0,0,0,.4)}
.ptr{position:absolute;left:50%;top:-14px;transform:translateX(-50%);width:0;height:0;border-left:20px solid transparent;border-right:20px solid transparent;border-top:44px solid #141414;z-index:3;filter:drop-shadow(0 4px 6px rgba(0,0,0,.4))}
.hub{position:absolute;left:50%;top:50%;width:19%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:#fff;border:6px solid #C2410C;display:grid;place-items:center;color:#EA5A0C;font-weight:900;font-size:clamp(22px,7vw,32px);z-index:2}
button{margin-top:24px;width:min(88vw,400px);border:0;border-radius:18px;padding:18px;font:900 20px Inter,system-ui;letter-spacing:.02em;background:#FACC15;color:#7A2E00;box-shadow:0 8px 0 #B45309,0 18px 30px rgba(0,0,0,.3);cursor:pointer}
button:active{transform:translateY(4px);box-shadow:0 4px 0 #B45309}
button:disabled{opacity:.55}
.card{margin-top:22px;width:min(88vw,400px);background:#fff;color:#7A2E00;border-radius:22px;padding:20px;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.3);animation:pop .5s cubic-bezier(.2,1.6,.4,1)}
.card b{display:block;font-size:26px;font-weight:900;color:#EA5A0C;margin:6px 0 8px;line-height:1.05}
.card p{font-weight:600;font-size:14px;line-height:1.4}.card code{background:#FFF1E6;padding:3px 8px;border-radius:8px;font-weight:800}
.card button{width:100%;margin-top:16px}
.boxes{margin-top:22px;width:min(92vw,420px);text-align:center}
.boxes h2{font-weight:900;font-size:24px;text-transform:uppercase;letter-spacing:-.01em}
.boxes p{font-weight:600;font-size:14px;margin-top:4px;opacity:.95}
.row{display:flex;gap:10px;justify-content:center;margin-top:16px}
.bx{flex:1;position:relative;background:rgba(255,255,255,.12);border-radius:20px;padding:10px 6px 8px;cursor:pointer;transition:transform .3s,opacity .4s}
.bx img{width:100%;filter:drop-shadow(0 10px 14px rgba(0,0,0,.35))}
.bx span{display:block;font-weight:800;font-size:12px;margin-top:4px;min-height:30px;line-height:1.2}
.bx.idle img{animation:bob 1.6s ease-in-out infinite}.bx.idle:nth-child(2) img{animation-delay:.25s}.bx.idle:nth-child(3) img{animation-delay:.5s}
.bx.shake img{animation:shake .5s linear 2}
.bx.win{transform:scale(1.12);background:#fff;color:#7A2E00;box-shadow:0 0 0 4px #FACC15,0 16px 40px rgba(0,0,0,.35)}
.bx.lose{opacity:.55;transform:scale(.92)}
@keyframes bob{50%{transform:translateY(-8px)}}
@keyframes shake{25%{transform:rotate(-10deg)}75%{transform:rotate(10deg)}}
.hide{display:none}
@keyframes pop{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}
.cf{position:fixed;top:-20px;width:10px;height:16px;z-index:9;animation:fall linear forwards}
.pf{position:fixed;top:-120px;z-index:8;animation:fall linear forwards;filter:drop-shadow(0 8px 12px rgba(0,0,0,.35));pointer-events:none}
.card .pi{display:block;margin:-60px auto 6px;max-width:58%;max-height:170px;filter:drop-shadow(0 12px 18px rgba(0,0,0,.3));animation:pop .7s cubic-bezier(.2,1.6,.4,1)}
@keyframes fall{to{transform:translateY(110vh) rotate(720deg)}}
</style></head><body>
<div class="logo">REGISTON<small>ACADEMY FILIALI</small></div>
<h1>Sovg'a<br>barabani</h1>
<div id="sub">Yuklanmoqda...</div>
<div class="wrap"><div class="ptr"></div><canvas id="c" width="720" height="720"></canvas><div class="hub">R</div></div>
<button id="go" disabled>🎡 AYLANTIRISH</button>
<div id="bxs" class="boxes hide"></div>
<div id="res" class="card hide"></div>
<script>
var tw = window.Telegram && Telegram.WebApp; if (tw) { tw.ready(); tw.expand(); try { tw.setHeaderColor("#EA5A0C"); tw.setBackgroundColor("#EA5A0C"); } catch (e) {} }
var qs = new URLSearchParams(location.search), Q = qs.get("q") || "", T = qs.get("test") === "1";
var IM = {}, P = [], seg = 0, rot = 0, c = document.getElementById("c"), x = c.getContext("2d");
var sub = document.getElementById("sub"), go = document.getElementById("go"), res = document.getElementById("res");
function isV(n) { return /vaucher/i.test(n); }
function slug(n) { return /pul$/.test(n) ? "cash" : /Premium/i.test(n) ? "premium" : /Koptok/i.test(n) ? "ball" : /100 000/.test(n) ? "v100" : isV(n) ? "v50" : /Matematika/i.test(n) ? "matbook" : /Ingliz/i.test(n) ? "engbook" :
  /Bloknot/i.test(n) ? "bloknot" : /UNO/i.test(n) ? "uno" : /Coffee/i.test(n) ? "coffee" : /Mafia/i.test(n) ? "mafia" : "gift"; }
function src(n) { return "/img/" + slug(n) + ".png"; }
function label(n) {
  var s = n.replace(" so'mlik", "").replace(" kitoblar to'plami", " kitoblari").replace(" va ", " + ");
  var w = s.split(" "); if (w.length < 2) return [s]; var h = Math.ceil(w.length / 2);
  if (isV(s)) h = w.length - 1; return [w.slice(0, h).join(" "), w.slice(h).join(" ")];
}
function draw() {
  var C = 360, R = 344; seg = 360 / P.length; x.clearRect(0, 0, 720, 720);
  x.beginPath(); x.arc(C, C, R + 16, 0, 7); x.fillStyle = "#C2410C"; x.fill();
  for (var i = 0; i < P.length; i++) {
    var a0 = (i * seg - 90 - seg / 2) * Math.PI / 180, a1 = a0 + seg * Math.PI / 180;
    x.beginPath(); x.moveTo(C, C); x.arc(C, C, R, a0, a1); x.closePath();
    x.fillStyle = isV(P[i]) ? "#FACC15" : (i % 2 ? "#FFFFFF" : "#EA5A0C"); x.fill();
    x.lineWidth = 3; x.strokeStyle = "#C2410C"; x.stroke();
  }
  for (var i = 0; i < P.length; i++) {
    var a = (i * seg - 90) * Math.PI / 180, L = label(P[i]);
    var im = IM[slug(P[i])];
    if (im && im.complete && im.naturalWidth) {  // sovg'a rasmi bo'lak chetida
      var s0 = 86, sc = Math.min(s0 / im.naturalWidth, s0 / im.naturalHeight), w0 = im.naturalWidth * sc, h0 = im.naturalHeight * sc;
      x.save(); x.translate(C + Math.cos(a) * R * 0.80, C + Math.sin(a) * R * 0.80); x.rotate(a + Math.PI / 2);
      x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 10; x.shadowOffsetY = 4; x.drawImage(im, -w0 / 2, -h0 / 2, w0, h0); x.restore();
    }
    x.save(); x.translate(C + Math.cos(a) * R * 0.47, C + Math.sin(a) * R * 0.47);
    x.rotate(a + (Math.cos(a) < -0.01 ? Math.PI : 0));
    x.fillStyle = isV(P[i]) ? "#7A2E00" : (i % 2 ? "#C2410C" : "#FFFFFF");
    x.font = "800 " + (P.length > 10 ? 20 : 22) + "px Inter, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    for (var j = 0; j < L.length; j++) x.fillText(L[j], 0, (j - (L.length - 1) / 2) * 24);
    x.restore();
  }
}
function setRot(d) { rot = d; c.style.transform = "rotate(" + d + "deg)"; }
function api(act, box) {
  return fetch("/api/wheel", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: tw ? tw.initData : "", q: Q, test: T, act: act, box: box }) }).then(function (r) { return r.json(); });
}
function confetti(n) {
  var cols = ["#FACC15", "#FFFFFF", "#FF8A3D", "#22C55E", "#38BDF8"];
  for (var i = 0; i < 70; i++) { var d = document.createElement("div"); d.className = "cf";
    d.style.left = Math.random() * 100 + "vw"; d.style.background = cols[i % cols.length];
    d.style.animationDuration = (2 + Math.random() * 2.5) + "s"; d.style.animationDelay = Math.random() * .6 + "s";
    document.body.appendChild(d); setTimeout(function (e) { e.remove(); }.bind(null, d), 5500); }
  if (!n) return;
  for (var i = 0; i < 22; i++) { var m = document.createElement("img"); m.className = "pf"; m.src = src(n);  // tushgan sovg'a "yomg'iri"
    var w = 54 + Math.random() * 46; m.style.width = w + "px"; m.style.left = (Math.random() * 100 - 8) + "vw";
    m.style.animationDuration = (2.4 + Math.random() * 2.6) + "s"; m.style.animationDelay = Math.random() * 1.4 + "s";
    document.body.appendChild(m); setTimeout(function (e) { e.remove(); }.bind(null, m), 6500); }
}
function show(j) {
  go.classList.add("hide"); res.classList.remove("hide");
  if (j.test) res.innerHTML = "🧪 SINOV — tushgan sovg'a<b></b><p>Bu sinov: sovg'a yozilmaydi, kod berilmaydi.</p>";
  else res.innerHTML = "🎉 Tabriklaymiz! Sovg'angiz:<b></b><p>📚 + <strong>BEPUL DARS</strong> (TOP-3 uchun)<br>🔖 Kod: <code></code><br>📍 Sovg'ani markazdan oling — administratorga kodni ko'rsating.</p>";
  var pi = document.createElement("img"); pi.className = "pi"; pi.src = src(j.sub || j.prize); res.insertBefore(pi, res.firstChild);
  res.style.marginTop = "70px";
  res.querySelector("b").textContent = j.prize; if (res.querySelector("code")) res.querySelector("code").textContent = j.code || "";
  var btn = document.createElement("button"); btn.textContent = T ? "🔄 YANA AYLANTIRISH" : "✅ YOPISH";
  btn.onclick = function () { if (T) { res.classList.add("hide"); bxs.classList.add("hide"); res.style.marginTop = ""; go.classList.remove("hide"); go.disabled = false; sub.textContent = "🧪 Sinov rejimi (adminlar)"; } else if (tw) tw.close(); };
  res.appendChild(btn);
  setTimeout(function () { res.scrollIntoView({ behavior: "smooth", block: "center" }); }, 200);
}
var bxs = document.getElementById("bxs");
function boxes(j) {  // MAXSUS SOVG'A: 3 ta bir xil quti
  go.classList.add("hide"); bxs.classList.remove("hide");
  bxs.innerHTML = "<h2>🎁 Maxsus sovg'a!</h2><p>3 ta qutidan BIRINI tanlang — omadingizni sinang! 🍀</p><div class='row'></div>";
  var row = bxs.querySelector(".row"), busy = false;
  setTimeout(function () { bxs.scrollIntoView({ behavior: "smooth", block: "center" }); }, 300);
  for (var i = 0; i < 3; i++) { var d = document.createElement("div"); d.className = "bx idle";
    d.innerHTML = "<img src='/img/gift.png'><span>" + (i + 1) + "-quti</span>"; d.dataset.i = i; row.appendChild(d);
    d.onclick = function () { if (busy) return; busy = true; var me = this, all = row.children;
      for (var a = 0; a < 3; a++) all[a].classList.remove("idle"); me.classList.add("shake"); sub.textContent = "Ochilmoqda... 🤞";
      try { tw && tw.HapticFeedback.impactOccurred("heavy"); } catch (e) {}
      api("pick", Number(me.dataset.i)).then(function (r) {
        if (!r.ok) { sub.textContent = r.msg || "Xatolik"; return; }
        setTimeout(function () {
          me.classList.remove("shake"); me.classList.add("win"); me.querySelector("img").src = src(r.sub); me.querySelector("span").textContent = r.sub;
          try { tw && tw.HapticFeedback.notificationOccurred("success"); } catch (e) {} confetti(r.sub); sub.textContent = "🎉🎉🎉";
          setTimeout(function () { var o = 0;  // qolgan qutilarda nima bor edi
            for (var a = 0; a < 3; a++) if (all[a] !== me) { all[a].classList.add("lose"); all[a].querySelector("img").src = src(r.others[o]); all[a].querySelector("span").textContent = r.others[o++]; } }, 1200);
          setTimeout(function () { show(r); }, 2600);
        }, 1000);
      }).catch(function () { sub.textContent = "Internet bilan muammo. Qayta urinib ko'ring."; busy = false; });
    };
  }
}
function spinTo(k, done) {
  var jit = (Math.random() - .5) * seg * .7, start = rot, base = start - (start % 360);
  var target = base + 360 * 7 + (360 - k * seg) % 360 + jit, t0 = performance.now(), D = 6500, last = Math.floor(start / seg);
  function f(now) {
    var t = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - t, 4), d = start + (target - start) * e;
    setRot(d); var s = Math.floor((d + seg / 2) / seg);
    if (s !== last) { last = s; try { tw && tw.HapticFeedback.selectionChanged(); } catch (er) {} }
    if (t < 1) requestAnimationFrame(f); else done();
  }
  requestAnimationFrame(f);
}
go.onclick = function () {
  go.disabled = true; sub.textContent = "Aylanmoqda... 🤞";
  api("spin").then(function (j) {
    if (!j.ok) { sub.textContent = j.msg || "Xatolik"; return; }
    if (j.state === "done") { sub.textContent = "Siz barabanni allaqachon aylantirgansiz 🙂"; show(j); return; }
    spinTo(j.k, function () { try { tw && tw.HapticFeedback.notificationOccurred("success"); } catch (e) {}
      if (j.state === "pick") { sub.textContent = "Wow! MAXSUS SOVG'A! 🤩"; confetti(); boxes(j); return; }
      sub.textContent = "🎉🎉🎉"; confetti(j.prize); show(j); });
  }).catch(function () { sub.textContent = "Internet bilan muammo. Qayta urinib ko'ring."; go.disabled = false; });
};
api("state").then(function (j) {
  P = j.prizes || []; P.forEach(function (n) { var k = slug(n); if (IM[k]) return; var m = new Image(); m.onload = draw; m.src = src(n); IM[k] = m; }); if (document.fonts) document.fonts.load("800 27px Inter").then(draw, draw); draw();
  if (!j.ok) { sub.textContent = j.msg || "Xatolik"; return; }
  if (j.state === "pick") { if (P[j.k] === j.prize) setRot(360 - j.k * seg); sub.textContent = "Qutini tanlang 👇"; boxes(j); return; }
  if (j.state === "done") { if (P[j.k] === j.prize) setRot(360 - j.k * seg); sub.textContent = "Siz barabanni aylantirgansiz 🙂"; show(j); return; }
  sub.textContent = T ? "🧪 Sinov rejimi (adminlar)" : "Siz TOP-3 dasiz! Bir marta aylantirish huquqi 🎁"; go.disabled = false;
}).catch(function () { sub.textContent = "Internet bilan muammo."; });
</script></body></html>`;

async function onMessage(env, m) {
  if (m.chat.type === "group" || m.chat.type === "supergroup") return onGroup(env, m);
  if (!m.from) return;
  const uid = m.from.id, chat = m.chat.id, text = (m.text || "").trim();
  if (m.chat.type !== "private") return;
  await ensureUser(env, m.from);
  if (text.startsWith("/start")) {
    const p = text.split(" ")[1] || "";
    if (p.startsWith("test_")) return intro(env, m.from, chat, p.slice(5));
    const u0 = await getJ(env, `user:${uid}`); if (u0?.state) { u0.state = null; await putJ(env, `user:${uid}`, u0); }
    if (p === "kurs" || p === "yozilish") return startEnroll(env, uid, chat);
    if (p === "sertifikat") return certFlow(env, m.from, chat);
    if (p === "dost" || p === "taklif") return inviteFlow(env, m.from, chat);
    if (p.startsWith("ref_")) {
      const by = p.slice(4);
      if (by !== String(uid) && !(await env.KV.get(`ref:j:${uid}`))) await env.KV.put(`ref:j:${uid}`, by);
      return startEnroll(env, uid, chat);
    }
    return menu(env, chat, "👋 <b>Assalomu alaykum! Registan Academy (Uchtepa) yordamchi botiga xush kelibsiz!</b>\n\n📝 Haftalik testlar · ✍️ Bepul sinov darsiga yozilish · 📚 Kurslar · 🕒 Guruhlar va vaqtlar · 📍 Manzil\n\n💬 Istalgan savolingizni yozing — javob beraman!");
  }
  if (text === "/menu") return menu(env, chat, "Asosiy menyu 👇");
  if (text === "/test") return intro(env, m.from, chat, null);
  if (text === "/top") return sendTop(env, chat);
  if (text === "/sertifikat") return certFlow(env, m.from, chat);
  if (text === "/taklif" || text === "/reyting") return inviteFlow(env, m.from, chat);
  if (text === "/id") return send(env, chat, `Sizning ID: <code>${uid}</code>`);
  if (text === "/ism") {
    const u = await getJ(env, `user:${uid}`); u.state = "await_name"; await putJ(env, `user:${uid}`, u);
    return send(env, chat, "Natijalarda ko‘rinadigan ism-familiyangizni yozing (masalan: <i>Aziza Karimova</i>).");
  }
  if (text === "/baraban" && isAdmin(env, uid))
    return send(env, chat, "🧪 <b>Baraban sinovi</b> (faqat adminlar)\n\nIstalgancha aylantiring — sovg'a yozilmaydi, kod berilmaydi.", testKb);
  if (text === "/havola" && isAdmin(env, uid)) {
    const me = await tg(env, "getMe", {});
    const qs = (await Promise.all((await allQuizzes(env)).map(id => getJ(env, `quiz:${id}`)))).filter(q => q && q.opens);
    return send(env, chat, "🔗 Testlar havolalari (kanal posti uchun):\n\n" + qs.map(q => `<b>${esc(q.title)}</b> (${human(q.opens)} – ${human(q.closes)})\nhttps://t.me/${me.result.username}?start=test_${q.id}`).join("\n\n"));
  }
  const u = await getJ(env, `user:${uid}`);
  if (!(u && u.state === "await_name") && await helpdesk(env, m)) return;
  if (u && u.state === "await_name") {
    const name = text.replace(/\s+/g, " ").slice(0, 40);
    if (name.length < 3 || name.startsWith("/")) return send(env, chat, "Iltimos, ism va familiyangizni yozing.");
    u.name = name; u.state = null; await putJ(env, `user:${uid}`, u);
    return send(env, chat, `✅ Ism saqlandi: <b>${esc(name)}</b>`);
  }
  return intro(env, m.from, chat, null);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/wheel") return new Response(WHEEL_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    if (url.pathname === "/api/wheel" && req.method === "POST") return wheelApi(req, env, ctx);
    if (url.pathname.startsWith("/img/")) { // sovg'a rasmlari (KV wimg:<slug>), Mini App uchun
      const k = url.pathname.slice(5).replace(/\.png$/, "").replace(/[^a-z0-9]/g, "");
      const b = await env.KV.get(`wimg:${k}`, "arrayBuffer");
      return b ? new Response(b, { headers: { "content-type": "image/png", "cache-control": "public, max-age=600" } }) : new Response("404", { status: 404 });
    }
    if (url.pathname === "/tg" && req.method === "POST") {
      if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
      const u = await req.json(); DBG = [];
      const mm = u.message; const sum = mm ? `${mm.chat.type} ${mm.chat.id} rep=${!!mm.reply_to_message} sc=${!!mm.sender_chat} ${(mm.text || mm.caption || "[media]").slice(0, 40)}` : Object.keys(u).join(",");
      try {
        if (u.message) await onMessage(env, u.message);
        else if (u.chat_member) await onChatMember(env, u.chat_member);
        else if (u.callback_query) {
          const cb = u.callback_query, data = cb.data || "";
          if (data.startsWith("go:")) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id }); await begin(env, cb, data.slice(3)); }
          else if (data.startsWith("cert:")) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id }); await certFlow(env, cb.from, cb.message.chat.id); }
          else if (data.startsWith("spin:")) await spin(env, cb, data.slice(5));
          else if (data === "tspin") await testSpin(env, cb);
          else if (data.startsWith("k:") || data.startsWith("i:") || data.startsWith("lt:") || data === "enr") {
            await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
            const ch = cb.message.chat.id, mid = cb.message.message_id;
            if (data === "enr") { await ensureUser(env, cb.from); await startEnroll(env, cb.from.id, ch); }
            else if (data === "k:") await coursesMenu(env, ch, mid);
            else if (data.startsWith("k:")) { const [, id, part] = data.split(":"); await courseView(env, ch, mid, id, part || ""); }
            else if (data.startsWith("i:")) await aboutView(env, ch, mid, data.slice(2));
            else await levelStep(env, cb, data);
          }
          else if (data.startsWith("a:")) { const [, id, i, k] = data.split(":"); await onAnswer(env, cb, id, Number(i), Number(k)); }
          else await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
        }
      } catch (e) { console.log("error", e.stack || e); DBG.push("EXC " + String(e.stack || e).slice(0, 300)); }
      try { const l = (await getJ(env, "dbg")) || []; l.unshift({ t: new Date().toISOString().slice(11, 19), u: sum, e: DBG }); await env.KV.put("dbg", JSON.stringify(l.slice(0, 40)), { expirationTtl: 3 * 86400 }); } catch {}
      return new Response("ok");
    }
    if (url.pathname === "/dbg") {
      if (url.searchParams.get("key") !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
      return new Response(JSON.stringify(await getJ(env, "dbg"), null, 1), { headers: { "content-type": "application/json; charset=utf-8" } });
    }
    if (url.pathname === "/notify" && req.method === "POST") { // jarima/davomat xabarlari (sessiyadan): KV ping:key bir martalik
      const b = await req.json().catch(() => ({})), pk = await env.KV.get("ping:key");
      if (!pk || b.key !== pk) return new Response("forbidden", { status: 403 });
      await env.KV.delete("ping:key");
      const to = b.to === "staff" ? await env.KV.get("staff:chat") : admins(env)[0];
      if (b.op === "admins") { const r = await tg(env, "getChatAdministrators", { chat_id: await env.KV.get("staff:chat") }); return new Response(JSON.stringify((r.result || []).map(a => ({ id: a.user.id, name: [a.user.first_name, a.user.last_name].filter(Boolean).join(" "), username: a.user.username || null, bot: a.user.is_bot }))), { headers: { "content-type": "application/json" } }); }
      const out = [];
      for (const t of (b.texts || [b.text]).filter(Boolean)) { const r = await tg(env, "sendMessage", { chat_id: to, parse_mode: "HTML", text: t }); out.push(r.ok ? r.result.message_id : r.description); }
      if (b.fines) for (const f of b.fines) await putJ(env, `fine:${f.code}`, f);
      return new Response(JSON.stringify({ to: b.to || "owner", out }), { headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/staffping") { // sinov: KV ping:key bilan; staff:chat bo'lsa guruhga, aks holda egasiga
      const pk = await env.KV.get("ping:key");
      if (!pk || url.searchParams.get("key") !== pk) return new Response("forbidden", { status: 403 });
      await env.KV.delete("ping:key");
      const staff = await env.KV.get("staff:chat"), to = staff || admins(env)[0], n = tashNow();
      const now = (await staffLessons(env, n)).filter(l => hm2min(l.start) <= n.min && n.min < hm2min(l.end || l.start) + 1);
      const text = now.length ? `🔔 <b>Hozir davom etayotgan darslar (${n.hm})</b>\n\n` + now.map(l => `⏰ ${l.start}–${l.end} · 👨‍🏫 ${esc(l.teacher)}\n📚 ${esc(l.group)}`).join("\n\n") + "\n\n✅ Davomatni EduTizimda belgilashni unutmang!" : `📋 Hozir (${n.hm}) dars yo'q.`;
      const r = await tg(env, "sendMessage", { chat_id: to, parse_mode: "HTML", text });
      return new Response(JSON.stringify({ to: staff ? "staff" : "owner", ok: r.ok, err: r.description || null }), { headers: { "content-type": "application/json" } });
    }
    if (url.pathname === "/diag") { // kanal va izohlar guruhi holati (faqat kalit bilan)
      if (url.searchParams.get("key") !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
      const me = await tg(env, "getMe", {}), ch = await tg(env, "getChat", { chat_id: "@RegistanLC_Academy" });
      const out = { me: me.result?.username, channel: ch.result ? { id: ch.result.id, linked_chat_id: ch.result.linked_chat_id } : ch };
      if (ch.result) out.bot_in_channel = (await tg(env, "getChatMember", { chat_id: ch.result.id, user_id: me.result.id })).result?.status;
      const g = ch.result?.linked_chat_id;
      if (g) { const gc = await tg(env, "getChat", { chat_id: g }); out.group = { title: gc.result?.title, username: gc.result?.username, slow: gc.result?.slow_mode_delay, perms: gc.result?.permissions };
        out.bot_in_group = (await tg(env, "getChatMember", { chat_id: g, user_id: me.result.id })).result; }
      out.webhook = (await tg(env, "getWebhookInfo", {})).result;
      return new Response(JSON.stringify(out, null, 1), { headers: { "content-type": "application/json; charset=utf-8" } });
    }
    if (url.pathname === "/setup") {
      if (url.searchParams.get("key") !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
      const hook = await tg(env, "setWebhook", { url: `${url.origin}/tg`, secret_token: env.WEBHOOK_SECRET, allowed_updates: ["message", "callback_query", "chat_member", "message_reaction"] });
      await tg(env, "setMyCommands", { commands: [
        { command: "test", description: "Ochiq testni boshlash" },
        { command: "top", description: "Natijalar" },
        { command: "menu", description: "Asosiy menyu" },
        { command: "sertifikat", description: "Sertifikat va sovg'a barabani" },
        { command: "taklif", description: "Do'st taklif qil — sovg'a yut" },
        { command: "ism", description: "Natijadagi ismni o‘zgartirish" } ] });
      const me = await tg(env, "getMe", {});
      const ok = hook.ok && me.ok;
      return new Response(`<meta charset="utf-8"><body style="font:20px system-ui;padding:40px">${ok ? "✅ Bot ulandi: @" + me.result.username : "❌ Xato: " + esc(JSON.stringify(hook))}</body>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    return new Response("Registan Academy test bot ishlayapti ✅", { headers: { "content-type": "text/plain; charset=utf-8" } });
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(staffTick(env)); if (new Date(event.scheduledTime || Date.now()).getUTCMinutes() === 5) ctx.waitUntil(wrapClosed(env)); },
};
