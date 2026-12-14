// Pinterest qidiruvidan rasm olish (egasi, 14-dek: "Pinterestdan postga oid rasm olib, logo qo'y").
// node kit/design3/pinterest.js "winter books cozy" OUTDIR [N=12]  -> OUTDIR/1.jpg..N.jpg + sheet.html
// Qoidalar: begona logo/watermark, boshqa o'quv markazi, AI odam surati, mashhur personaj (Disney va h.k.) bo'lgan rasmni TANLAMANG.
// Odam yuzi ko'rinadigan rasmlardan qoching (ustoz/o'quvchi suratlari faqat egasidan). Tanlangan rasmni posts/<sana>/ ga ko'chiring.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const [q, out, n = 12] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', viewport: { width: 1400, height: 2200 } });
  await p.goto('https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(6000);
  let urls = await p.$$eval('img', els => els.map(e => e.src).filter(s => /i\.pinimg\.com\/\d+x\//.test(s)));
  urls = [...new Set(urls)].slice(0, +n);
  const got = [];
  for (let i = 0; i < urls.length; i++) {
    for (const size of ['originals', '736x']) {
      const u = urls[i].replace(/\/\d+x\//, `/${size}/`);
      const r = await p.request.get(u);
      if (r.ok()) { const f = path.join(out, `${i + 1}.jpg`); fs.writeFileSync(f, await r.body()); got.push([i + 1, u]); break; }
    }
  }
  fs.writeFileSync(path.join(out, 'urls.json'), JSON.stringify(got, null, 1));
  console.log('ok', got.length);
  await b.close();
})();
