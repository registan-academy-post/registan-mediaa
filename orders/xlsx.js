// Eng sodda XLSX (Excel) yozuvchi — tashqi kutubxonasiz, Cloudflare Worker da ishlaydi.
// ZIP ichida fayllar siqilmasdan (store) saqlanadi; Excel, Google Sheets va Telegram ko'rib turadi.

const te = new TextEncoder();

const CRC_JAD = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_JAD[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(fayllar) {
  const bolaklar = [];
  const markaz = [];
  let siljish = 0;
  for (const f of fayllar) {
    const nom = te.encode(f.name);
    const crc = crc32(f.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(8, 0, true); // store
    lh.setUint16(12, 0x5021, true); // sana: 2020-01-01
    lh.setUint32(14, crc, true);
    lh.setUint32(18, f.data.length, true);
    lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, nom.length, true);
    bolaklar.push(new Uint8Array(lh.buffer), nom, f.data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(10, 0, true); // store
    ch.setUint16(14, 0x5021, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, f.data.length, true);
    ch.setUint32(24, f.data.length, true);
    ch.setUint16(28, nom.length, true);
    ch.setUint32(42, siljish, true);
    markaz.push(new Uint8Array(ch.buffer), nom);

    siljish += 30 + nom.length + f.data.length;
  }
  const markazHajmi = markaz.reduce((s, b) => s + b.length, 0);
  const oxiri = new DataView(new ArrayBuffer(22));
  oxiri.setUint32(0, 0x06054b50, true);
  oxiri.setUint16(8, fayllar.length, true);
  oxiri.setUint16(10, fayllar.length, true);
  oxiri.setUint32(12, markazHajmi, true);
  oxiri.setUint32(16, siljish, true);

  const hamma = [...bolaklar, ...markaz, new Uint8Array(oxiri.buffer)];
  const jami = hamma.reduce((s, b) => s + b.length, 0);
  const natija = new Uint8Array(jami);
  let p = 0;
  for (const b of hamma) { natija.set(b, p); p += b.length; }
  return natija;
}

const x = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  // Excel XML da taqiqlangan boshqaruv belgilari
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export function ustunHarfi(n) { // 1 -> A, 27 -> AA
  let s = "";
  while (n > 0) { const q = (n - 1) % 26; s = String.fromCharCode(65 + q) + s; n = (n - q - 1) / 26; }
  return s;
}

// jadval: { nom, ustunlar:[{sarlavha, kenglik}], satrlar:[[qiymat, ...]] }
// Matn satr bo'lib, raqam son bo'lib yoziladi.
export function xlsx({ nom = "Hisobot", ustunlar, satrlar }) {
  const kenglik = ustunlar
    .map((u, i) => `<col min="${i + 1}" max="${i + 1}" width="${u.kenglik || 14}" customWidth="1"/>`)
    .join("");

  const katak = (v, r, c, uslub) => {
    const a = `${ustunHarfi(c)}${r}`;
    const s = uslub ? ` s="${uslub}"` : "";
    if (typeof v === "number" && Number.isFinite(v)) return `<c r="${a}"${s}><v>${v}</v></c>`;
    if (v === null || v === undefined || v === "") return `<c r="${a}"${s}/>`;
    return `<c r="${a}"${s} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };

  const bosh = `<row r="1">${ustunlar.map((u, i) => katak(u.sarlavha, 1, i + 1, 1)).join("")}</row>`;
  const tana = satrlar
    .map((s, i) => `<row r="${i + 2}">${s.map((v, j) => katak(v, i + 2, j + 1)).join("")}</row>`)
    .join("");

  const oxirgiUstun = ustunHarfi(ustunlar.length);
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><outlinePr/></sheetPr><dimension ref="A1:${oxirgiUstun}${satrlar.length + 1}"/><sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${kenglik}</cols><sheetData>${bosh}${tana}</sheetData><autoFilter ref="A1:${oxirgiUstun}${satrlar.length + 1}"/></worksheet>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC00A1F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const fayllar = [
    {
      name: "[Content_Types].xml",
      data: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    },
    {
      name: "_rels/.rels",
      data: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    },
    {
      name: "xl/workbook.xml",
      data: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(nom).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    },
    { name: "xl/styles.xml", data: te.encode(styles) },
    { name: "xl/worksheets/sheet1.xml", data: te.encode(sheet) },
  ];

  return zip(fayllar);
}
