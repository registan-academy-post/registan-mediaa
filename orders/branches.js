// Filiallar bo'limi — Telegram bot menyusi
// KV kalitlari:
//   br:<id>   {name, hudud:"shahar"|"viloyat", phones:[], lat, long, address}
//   brIndex   [{id, name, hudud}, ...]
//   st:<uid>  {step, id}  — admin qo'shish oqimi holati

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const MENYU = {
  keyboard: [[{ text: "🏢 Filiallar" }]],
  resize_keyboard: true,
  is_persistent: true,
};

export const slug = (nom) =>
  String(nom).toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9а-яё]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

export const isAdmin = (env, uid) =>
  String(env.ADMINS || "").split(",").map((s) => s.trim()).filter(Boolean).includes(String(uid));

const getJ = async (kv, k) => { const v = await kv.get(k); return v ? JSON.parse(v) : null; };
const putJ = (kv, k, v) => kv.put(k, JSON.stringify(v));

// ---------- hudud ----------
export const HUDUD = {
  shahar: { nom: "Toshkent shahar", emoji: "🏙" },
  viloyat: { nom: "Viloyatlar", emoji: "🌄" },
};

// Toshkent shahri taxminiy chegarasi
const shaharda = (lat, long) => lat >= 41.15 && lat <= 41.42 && long >= 69.10 && long <= 69.50;

// Lokatsiyasi yo'q filiallar uchun nom bo'yicha taxmin
const SHAHAR_SOZLARI = [
  "chilonzor", "yakkasaroy", "qo'yliq", "qoyliq", "uchtepa", "olmazor", "sergeli",
  "yashnobod", "mirzo ulug", "universam", "qoratosh", "chorsu", "risoviy", "shoxsaroy",
  "algaritm", "algoritm", "drujba", "mega", "sampi", "sayram", "ttz", "yunusobod",
  "shahriston", "cho'pon", "chopon", "diadora", "hokimyat", "sebzor", "beruniy",
];

export function hududAniqla({ name = "", lat, long }) {
  if (lat != null && long != null) return shaharda(lat, long) ? "shahar" : "viloyat";
  const n = String(name).toLowerCase();
  return SHAHAR_SOZLARI.some((s) => n.includes(s)) ? "shahar" : "viloyat";
}

// ---------- saqlash ----------
export const indeks = async (kv) => (await getJ(kv, "brIndex")) || [];

export const indeksSaqla = (kv, idx) =>
  putJ(kv, "brIndex", [...idx].sort((a, b) => a.name.localeCompare(b.name, "uz")));

/** Bitta filialni saqlaydi va indeksni yangilaydi. */
export async function saqla(kv, id, data) {
  await putJ(kv, `br:${id}`, data);
  const idx = await indeks(kv);
  const yozuv = { id, name: data.name, hudud: data.hudud || hududAniqla(data) };
  const i = idx.findIndex((x) => x.id === id);
  i >= 0 ? (idx[i] = yozuv) : idx.push(yozuv);
  await indeksSaqla(kv, idx);
}

/** Ko'p filialni yozadi, indeksni esa oxirida bir marta — KV limitiga urilmaslik uchun. */
export async function kopSaqla(kv, royxat) {
  const idx = await indeks(kv);
  for (const { id, data } of royxat) {
    await putJ(kv, `br:${id}`, data);
    const yozuv = { id, name: data.name, hudud: data.hudud || hududAniqla(data) };
    const i = idx.findIndex((x) => x.id === id);
    i >= 0 ? (idx[i] = yozuv) : idx.push(yozuv);
  }
  await indeksSaqla(kv, idx);
}

// ---------- ko'rinish ----------
const telLink = (t) => `<a href="tel:${esc(String(t).replace(/[^\d+]/g, ""))}">${esc(t)}</a>`;

export function filialMatni(b) {
  const h = HUDUD[b.hudud] || HUDUD.viloyat;
  const satrlar = [`🏢 <b>${esc(b.name)}</b>`, `<i>${h.emoji} ${esc(h.nom)}</i>`, ""];
  if (b.phones?.length) satrlar.push(...b.phones.map((t) => `📞 ${telLink(t)}`));
  else satrlar.push("📞 <i>raqam kiritilmagan</i>");
  if (b.address) satrlar.push("", `📍 ${esc(b.address)}`);
  if (!b.lat) satrlar.push("", "<i>Lokatsiya kiritilmagan</i>");
  return satrlar.join("\n");
}

export function hududTugmalari(idx) {
  const n = (h) => idx.filter((x) => x.hudud === h).length;
  return {
    inline_keyboard: [
      [{ text: `🏙 Toshkent shahar — ${n("shahar")} ta`, callback_data: "h:shahar:0" }],
      [{ text: `🌄 Viloyatlar — ${n("viloyat")} ta`, callback_data: "h:viloyat:0" }],
    ],
  };
}

const SAHIFA = 8;

export function royxatTugmalari(idx, hudud, sahifa = 0, admin = false) {
  const royxat = idx.filter((x) => x.hudud === hudud);
  const boshi = sahifa * SAHIFA;
  const kb = royxat.slice(boshi, boshi + SAHIFA).map((x) => [{ text: x.name, callback_data: `b:${x.id}` }]);
  const nav = [];
  if (sahifa > 0) nav.push({ text: "‹ Oldingi", callback_data: `h:${hudud}:${sahifa - 1}` });
  if (boshi + SAHIFA < royxat.length) nav.push({ text: "Keyingi ›", callback_data: `h:${hudud}:${sahifa + 1}` });
  if (nav.length) kb.push(nav);
  kb.push([{ text: "‹ Hududlar", callback_data: "hud" }]);
  if (admin) kb.push([{ text: "➕ Yangi filial", callback_data: "yangi" }]);
  return { inline_keyboard: kb };
}

export function filialTugmalari(id, b, admin) {
  if (!admin) return undefined;
  const teskari = b?.hudud === "shahar" ? "viloyat" : "shahar";
  return {
    inline_keyboard: [
      [{ text: "📞 Raqamlar", callback_data: `tel:${id}` },
       { text: "📍 Lokatsiya", callback_data: `loc:${id}` }],
      [{ text: `🔁 ${HUDUD[teskari].nom}ga ko'chirish`, callback_data: `hud:${id}` }],
      [{ text: "‹ Ro'yxatga", callback_data: `h:${b?.hudud || "shahar"}:0` }],
    ],
  };
}

// ---------- qidiruv ----------
export function qidir(idx, matn) {
  const q = String(matn).toLowerCase().trim();
  if (q.length < 2) return [];
  return idx.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 12);
}

// ---------- admin oqimi ----------
export const holatOl = (kv, uid) => getJ(kv, `st:${uid}`);
export const holatQoy = (kv, uid, v) => (v ? putJ(kv, `st:${uid}`, v) : kv.delete(`st:${uid}`));

export function raqamlarniAjrat(matn) {
  return String(matn)
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => /\d{7,}/.test(s))
    .slice(0, 5);
}
