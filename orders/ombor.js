// Ombor qoldig'i: bito dagi omborlar bo'yicha kitob miqdori,
// "100 tadan kam qolganlar" matni va Excel jadvali.

// bito ombor ID lari (admin/good/stock/get-paging dagi warehouse.name dan aniqlangan)
export const OMBOR = {
  "639dbb7cdf2e01a21ee7e3be": { nom: "Shirin", tur: "sotuv" },
  "639dbbbadf2e01a21ee7e47b": { nom: "Solnichniy", tur: "sotuv" },
  "639c7e4962209065b8579b93": { nom: "Academiya", tur: "sotuv" },
  "639dc2cd9e9201b2513d00d7": { nom: "Bosmaxona", tur: "ishlab" },
  "639dbd709204af50aee420fa": { nom: "Nuqson", tur: "nuqson" },
};

export const CHEGARA = 100; // "kam qoldi" chegarasi

const n = (v) => Math.round(Number(v) || 0);

// Uzun nomni qisqartiradi: mualliflar qavsini va A4/A5 formatini olib tashlaydi.
export function qisqaKitob(nom) {
  return String(nom || "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+A[45]\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim() || String(nom || "");
}

// goods: admin/goods/get-choose/with-quantity natijasidagi ro'yxat
export function qoldiqlar(goods) {
  const satrlar = [];
  for (const p of goods || []) {
    if (!p?.is_product) continue; // "To'lov" kabi xizmatlar hisobga olinmaydi
    const w = p._warehouses || {};
    const r = {
      nom: String(p.name || "").trim(),
      shirin: 0, soln: 0, academiya: 0, bosmaxona: 0, nuqson: 0, boshqa: 0,
      bron: 0, yolda: 0, sotuvda: 0,
    };
    for (const [id, o] of Object.entries(w)) {
      const miqdor = n(o?.amount);
      const meta = OMBOR[id];
      if (meta?.nom === "Shirin") r.shirin += miqdor;
      else if (meta?.nom === "Solnichniy") r.soln += miqdor;
      else if (meta?.nom === "Academiya") r.academiya += miqdor;
      else if (meta?.nom === "Bosmaxona") r.bosmaxona += miqdor;
      else if (meta?.nom === "Nuqson") r.nuqson += miqdor;
      else r.boshqa += miqdor;
      if (meta?.tur === "sotuv" || !meta) {
        r.bron += n(o?.booked);
        r.yolda += n(o?.in_transit);
      }
    }
    r.sotuvda = r.shirin + r.soln + r.academiya + r.boshqa;
    satrlar.push(r);
  }
  satrlar.sort((a, b) => a.sotuvda - b.sotuvda || a.nom.localeCompare(b.nom));
  return satrlar;
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const son = (v) => n(v).toLocaleString("ru-RU").replace(/ /g, " ");

// Guruhga yuboriladigan matn: faqat chegaradan kam qolganlar.
export function kamMatni(satrlar, { chegara = CHEGARA, sana } = {}) {
  const kam = satrlar.filter((r) => r.sotuvda < chegara);
  const yoq = kam.filter((r) => r.sotuvda === 0);
  const oz = kam.filter((r) => r.sotuvda > 0);

  const jamiSotuv = satrlar.reduce((s, r) => s + r.sotuvda, 0);
  const bosh = [
    `📉 <b>Kam qolgan kitoblar</b>${sana ? ` — ${sana}` : ""}`,
    `<i>Chegara: ${chegara} donadan kam · omborda jami ${son(jamiSotuv)} dona · ${satrlar.length} nom</i>`,
  ];

  if (!kam.length) {
    bosh.push("", "✅ Hamma kitobdan 100 donadan ko'p bor.");
    return bosh.join("\n");
  }

  const satr = (r) => {
    const q = esc(qisqaKitob(r.nom));
    const qism = [`<b>${son(r.sotuvda)}</b> dona`];
    if (r.bosmaxona) qism.push(`bosmaxonada ${son(r.bosmaxona)}`);
    if (r.yolda) qism.push(`yo'lda ${son(r.yolda)}`);
    return `• ${q} — ${qism.join(", ")}`;
  };

  if (yoq.length) {
    bosh.push("", `🔴 <b>Tugagan (${yoq.length} nom)</b>`, ...yoq.map(satr));
  }
  if (oz.length) {
    bosh.push("", `🟡 <b>Oz qolgan (${oz.length} nom)</b>`, ...oz.map(satr));
  }
  bosh.push("", `<i>To'liq ro'yxat — biriktirilgan Excel faylda.</i>`);
  return bosh.join("\n");
}

// Excel jadvali uchun ustun va satrlar
export function qoldiqJadval(satrlar) {
  return {
    nom: "Qoldiq",
    ustunlar: [
      { sarlavha: "№", kenglik: 5 },
      { sarlavha: "Kitob nomi", kenglik: 62 },
      { sarlavha: "Shirin", kenglik: 10 },
      { sarlavha: "Solnichniy", kenglik: 12 },
      { sarlavha: "Academiya", kenglik: 11 },
      { sarlavha: "Boshqa", kenglik: 9 },
      { sarlavha: "JAMI (sotuvda)", kenglik: 15 },
      { sarlavha: "Bosmaxonada", kenglik: 13 },
      { sarlavha: "Bron", kenglik: 9 },
      { sarlavha: "Yo'lda", kenglik: 9 },
      { sarlavha: "Nuqson", kenglik: 9 },
    ],
    satrlar: satrlar.map((r, i) => [
      i + 1, r.nom, r.shirin, r.soln, r.academiya, r.boshqa,
      r.sotuvda, r.bosmaxona, r.bron, r.yolda, r.nuqson,
    ]),
  };
}

export const faylNomi = (sana) => `Regbooks-qoldiq-${sana}.xlsx`;
