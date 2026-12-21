// Qorovul — Regbooks Shirin omboridagi savdolarni va bito ga ulangan qurilmalarni kuzatadi.
// Har 5 daqiqada tekshiriladi; yangisi topilsa egasining shaxsiy chatiga darhol xabar ketadi.
//
// MUHIM cheklov: bito API si kim qaysi kompyuterdan kirganini ko'rsatmaydi —
// IP ham, brauzer ham, sessiya jurnali ham yo'q (web-hook uchun "boss" roli kerak).
// Shuning uchun qorovul HAR BIR savdoni xabar qiladi: egasi o'zi qilmaganini darhol payqaydi.
// Qurilmalar ro'yxati (settings/device) esa yangi telefon/POS ulansa ko'rsatadi.

export const SHIRIN_OMBOR = "639dbb7cdf2e01a21ee7e3be"; // Asosiy ombor (Shirin)

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const son = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU").replace(/ /g, " ");

const TZ = 5 * 3600 * 1000;
const p2 = (x) => String(x).padStart(2, "0");

function vaqt(iso) {
  const d = new Date(new Date(iso).getTime() + TZ);
  return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)} · ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

const HOLAT = {
  new: "Yangi", accepted: "Qabul qilingan", in_progress: "Jarayonda",
  done: "Bajarildi", canceled: "Bekor qilingan", paid: "To'langan",
};

// Omborda yangi savdo (tranzaksiya)
export function savdoMatni(t) {
  const kim = t.created_by?.full_name || "—";
  const mas = t.responsible?.full_name;
  const satrlar = [
    `🔔 <b>Omborda tranzaksiya</b> — ${esc(t.warehouse?.name || "—")}`,
    "",
    `🧾 Hujjat: <b>${esc(t.uuid || t.number || "—")}</b>`,
    `👤 Kim kiritdi: <b>${esc(kim)}</b>`,
  ];
  if (mas && mas !== kim) satrlar.push(`🙋 Mas'ul: ${esc(mas)}`);
  satrlar.push(
    `🏢 Mijoz: ${esc(t.customer?.name || "—")}`,
    `💰 Summa: <b>${son(t.total_price)}</b> so'm`,
    `🕒 ${vaqt(t.created_at || t.date)}`,
    `🔖 Holati: ${esc(HOLAT[t.state] || t.state || "—")}`,
    "",
    `<i>Bu siz emasmisiz? Darhol bito parolini almashtiring.</i>`,
  );
  return satrlar.join("\n");
}

// Qurilmalar ro'yxatidagi o'zgarish
export function qurilmaMatni(d, sabab) {
  const bosh = sabab === "yangi"
    ? "🖥 <b>bito ga YANGI qurilma qo'shildi</b>"
    : "🖥 <b>Qurilma holati o'zgardi</b>";
  return [
    bosh,
    "",
    `📛 Nomi: <b>${esc(d.name || d.device_name || "—")}</b>`,
    `🔑 IMEI: <code>${esc(d.imei || "—")}</code>`,
    `🚦 Holati: <b>${esc(d.status || "—")}</b>`,
    d.app_version ? `📱 Ilova: ${esc(d.app_version)}` : null,
    `🕒 ${vaqt(d.created_at)}`,
    "",
    `<i>Siz qo'shmagan bo'lsangiz — bito da bu qurilmani bloklang.</i>`,
  ].filter(Boolean).join("\n");
}

// Qurilma yozuvidan faqat kuzatiladigan maydonlar
export const qurilmaHolati = (d) => ({
  status: d.status || null,
  imei: d.imei || null,
  nom: d.name || d.device_name || null,
});

export const qurilmaOzgardi = (eski, yangi) =>
  !eski || eski.status !== yangi.status || eski.imei !== yangi.imei || eski.nom !== yangi.nom;
