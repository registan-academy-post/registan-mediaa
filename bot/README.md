# Test boti — @RegistanAcademyYordamchiBot

Cloudflare Worker `registan-test-bot` (hisob: egasining Cloudflare hisobi), KV: `registan-test-kv`.
- Jadval: Dushanba — matematika, Chorshanba — ingliz tili, Juma — rus tili; 18:00–21:00 (Toshkent).
- 21:05 da (cron `5 16 * * 1,3,5` UTC) TOP-3 ga tabrik, adminga (5663766757) yakun.
- Admin (ADMINS) testni istalgan vaqtda sinab ko'ra oladi.
- Savollar KV da `quiz:<YYYY-MM-DD>` kalitida: {subject, level, topic, questions:[{q, o:[4], c, e}]}. Namunalar: quizzes/.
- Maxfiy: BOT_TOKEN (egasi Cloudflare da qo'ygan), WEBHOOK_SECRET. Repoga yozilmaydi.
- Joylash: Cloudflare API (api.cloudflare.com, token muhitda saqlangan), metadata `keep_bindings: ["secret_text"]` bilan — aks holda BOT_TOKEN o'chib ketadi.
- Darajalar (17-noyabr): quiz `levels:[{id,name,topic,questions}]` bo'lsa, bot test boshida darajani tanlatadi; TOP-3 har daraja uchun alohida.
  Sovg'a tabrigi faqat MIN_SCORE (5) va undan yuqori ballga. Rejasi: matematika 3 daraja (Boshlang'ich / O'rta / Yuqori — bot/syllabus/matematika.md),
  ingliz tili 3 daraja (Beginner A1 / Elementary A2 / Pre-Intermediate+ B1), rus tili hozircha 1 daraja.
- Lokal sinov: `node bot/test_harness.mjs` (Telegram va KV soxta, darajali oqimni tekshiradi).

## ANTISPAM (2-dekabr) — kanal izohlari guruhi
- Egasi botni izohlar guruhiga ADMIN qilib qo'shishi kerak (Xabarlarni o'chirish + Foydalanuvchilarni bloklash huquqi).
- Guruh adminlari, kanal postlari tegilmaydi. Firibgarlik so'zlari (kompensatsiya, hisobimga ... tushdi, vplt, daromad, kripto, kazino ...)
  yoki pul summasi -> o'chirish + BAN. Faqat havola -> o'chirish. Havola + forward -> BAN. Har holatda ADMINS ga xabar.
- Narx AYTILMAYDI (egasi): menejer +998935512700, @UchtepaAcademyManager. Noma'lum savol: samimiy javob + telefon, Telegram, manzil.

## Sertifikat va sovg'a barabani (2-dekabr)
- Menyu «🎓 Sertifikat olish» (yoki /sertifikat): oxirgi yopilgan testda TOP-3 bo'lsa — sertifikat (KV `cert:<qid>:<uid>`, kit/design3/results.py yasaydi)
  va bir martalik «🎡 Barabanni aylantirish». Qolganlarga o'rni va bali.
- Baraban (21-dekabr, egasi): 9 segment — 50 000 vaucher ×2, 100 000 vaucher ×1, Matematika kitoblar to'plami, Ingliz tili kitoblar to'plami,
  UNO kartasi, Coffee va shirinlik, Mafia kartasi, Maxsus sovg'a; har segment teng (w=1). Admin sinovi: /baraban (hech narsa yozilmaydi).
- MINI APP baraban (21-dekabr): «🎡 Barabanni aylantirish» tugmasi web_app — /wheel?q=<quiz> sahifasi (worker ichida, WHEEL_HTML).
  Sahifa /api/wheel ga Telegram initData yuboradi; worker imzoni BOT_TOKEN bilan tekshiradi, TOP-3 ni tekshiradi va sovg'ani O'ZI tanlaydi
  (spinCore), sahifa faqat o'sha bo'lakka aylantirib ko'rsatadi. Chatga tabrik + adminlarga xabar ~7 s dan keyin. Eski GIF tugmasi (spin:) zaxira.
  Yutganda konfetti + TUSHGAN SOVG'A RASMI «yomg'ir» bo'lib sochiladi. Rasmlar KV `wimg:<slug>` (v50, v100, matbook, engbook, bloknot,
  uno, mafia, coffee, gift), /img/<slug>.png orqali beriladi; repoga qo'yilmaydi (Pinterest mahsulot rasmlari, foni rembg bilan olingan;
  vaucherlar o'zimiz chizgan). Kitoblar: egasi tanlagan (21-dek).
- MAXSUS SOVG'A (egasi, 21-dek): Mini App'da tushsa 3 ta bir xil quti chiqadi, bola birini tanlaydi; ichidagini SERVER tanlaydi
  (SUBS / KV `subprizes`: 50 000 so'm pul, 1 oylik Telegram Premium, Koptok — teng ehtimol), keyin qolgan qutilarda nima borligi ko'rsatiladi.
  Tanlamay yopsa — prize.pending, /sertifikat «🎁 Qutini tanlash» tugmasini beradi. GIF zaxirada sub-sovg'a darhol tanlanadi.
- Baraban: og'irliklar KV `prizes` = [{name,w}] (tartib bot/wheel/make_wheel.py dagi P bilan bir xil bo'lsin), yo'q bo'lsa worker.js PRIZES.
  Animatsiyalar: KV `wheel:<k>` (bot/wheel/prize_<k>.gif), birinchi yuborilgandan keyin `wheelfid:<k>`.
  Natija `prize:<qid>:<uid>` {prize, code}, adminlarga «🎡 Baraban» xabari. Sovg'a markazdan kod bilan olinadi.
- Manzil tugmasi / manzil savoli — lokatsiya (sendVenue) ham yuboriladi.

## Sayt bo'limlari (3-dekabr)
- `bot/site.json` → KV `site`. Manba: registanlc-academy-branch.netlify.app (+ egasi tuzatishlari: Mr Johns IELTS 8.5 / 8 yil / 1200+, Odinaxon — rus tili).
- Menyu: «📚 Kurslar» (10 fan: umumiy, kurs haqida, darsliklar, ustozlar, savollar), «ℹ️ Biz haqimizda» (nega Registon, tarix, Prezident tashrifi,
  natijalar, ustozlar, 3 qadam, FAQ, manzil), «📊 Darajamni bilish» (saytdagi daraja testlari; natija adminlarga boradi — lid).
- Sayt yangilansa: site.json ni qayta yasab KV `site` ga yuklash kifoya (kod o'zgarmaydi).

## STAFF guruhi — dars boshlandi + davomat eslatmasi (22-dekabr)
- Bot ustozlar guruhida (STAFF) admin. Guruhda admin `/staff` yozadi -> KV `staff:chat`. `/bugun` — bugungi darslar.
- Antispam va izohlarga avto-javob endi FAQAT kanalning izohlar guruhida (KV `linked_chat`); boshqa guruhlar `grp:<id>` ga yoziladi.
- Jadval: KV `staff:tt` = `{updated, source, lessons:[{date:"YYYY-MM-DD"| wd:[1..7], start, end, teacher, group, tg?}]}`.
  Har kuni ertalab EduTizim `edutizim_timetable_list` dan yangilanadi (scheduled task). Rayxona Temirova kiritilmaydi.
- Cron `*/5 * * * *`: dars boshlangandan 0–10 daqiqa ichida bir marta xabar (`staffsent:` kaliti). wrapClosed har soat :05 da.
- Xabar matnida "bot" so'zi yo'q (egasi: ustozlar bot ekanini bilmasin).

## Davomat jarimalari (egasi, 22-dekabr) — SINOV: xabarlar faqat egasiga
- Davomat dars boshlanishidan hisoblanadi (birinchi belgi vaqti = attendance markHistory[0].date, guruh bo'yicha eng ertasi):
  Ko'pi bilan 3 xabar, bitta kod bilan (egasi, 22-dek): start+15 qilinmagan — 30 000; start+45 qilinmagan — "Jarima yangilandi" 50 000;
  23:39 gacha qilinmagan — 150 000. Har xabar oxirida: "Hurmatli ustoz, bu jarima oyligingizdan kesib tashlanadi. Tartib-intizomga jiddiy rioya qilaylik."
- Har jarimaga kod: `J-YYMMDD-NN`. KV `fine:<kod>`. Sessiyadan `/notify` (POST, bir martalik KV `ping:key`) orqali yuboriladi.
- Tekshiruv nuqtalari: har dars uchun start+15, start+45 va 23:39 kunlik yakun. EduTizim: edutizim_attendance_history
  (state attended/unreasonable/reasonable, groupId, limit 1). O'qituvchi ismlari va jarimalar REPOGA YOZILMAYDI (repo ochiq).
