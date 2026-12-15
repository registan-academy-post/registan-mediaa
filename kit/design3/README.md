# Kundalik postlar — yo'riqnoma (KANAL YURITISH, egasi tasdiqlagan, 24-noyabr / 1-dekabr)

Avval CLAUDE.md ni to'liq o'qing. Bu fayl har bir vaqt uchun aniq ish tartibi. Barcha vaqtlar Toshkent (UTC+5).

## Umumiy qoidalar (hamma postlar)
- TELEFON RAQAM probelsiz yoziladi: +998935512700 (egasi, 3-dekabr). Matnda ham, rasmda ham.
- GitHub cron (*/30) ISHLAMAYAPTI (3-dekabr): har bir pending post uchun vaqtida send_later (HH:01) qo'yib, gh api ... /dispatches orqali chiqaring.
- Rasm: `python3 kit/design3/render.py spec.json out.jpg` (suratsiz uslub; spec turlari render.py boshida).
  Ustoz SURATLARI ishlatilmaydi (egasi yangilarini yuboradi). Istisno: Mr Johns (kit/design2/photos/johns_cut.png).
  Begona/AI/boshqa filial suratlari TAQIQLANGAN.
- Caption (parse_mode HTML): BUTUN matn <b> qalin, har qatorda emoji, qatorlar orasida BO'SH QATOR, sarlavha KATTA HARF,
  hafta kunlari bosh harf bilan. Oxirida kit/design3/footer.txt. Caption ≤ 1024 belgi (teglarsiz).
- INLINE TUGMA (reply_markup) QO'YILMAYDI (3-dekabr): Telegram tugmali postda IZOH tugmasini yashiradi, egasi izohlar ko'rinmayapti dedi.
  Havolalar caption ichida: <a href="https://registan.edutizim.uz/order/entry/?survey=s33">Bepul darsga yozilish</a>, test e'lonida
  <a href="https://t.me/RegistanAcademyYordamchiBot?start=test_<id>">🚀 TESTNI BOSHLASH</a> (alohida qatorda, qalin).
- Faktlar faqat manbadan: EduTizim (Registon_Academy konnektori), sayt registanlc-academy-branch.netlify.app (var USTOZLAR),
  CLAUDE.md dagi egasi tuzatishlari (Mr Johns: 8 yil, IELTS 8.5, 1200+ o'quvchi; Odinaxon: 3 yil). Narx, chegirma, sana O'YLAB TOPILMAYDI.
- HECH QACHON soxta ism, natija, qatnashchi, sharh yozilmaydi.
- Yuborish: rasmni posts/<sana>/<HHMM>_<nom>.jpg ga, queue/pending/<sana>-<HHMM>-<nom>.json (not_before = slot vaqti +05:00) yozing,
  commit (user Claude) + push. Slot vaqti kelganda (until-loop bilan kuting) workflow ni ishga tushiring:
  `gh api -X POST repos/registan-academy-post/registan-mediaa/actions/workflows/post.yml/dispatches -f ref=main`,
  so'ng queue/sent da `ok: true` ekanini tekshiring.
  DIQQAT: not_before allaqachon o'tgan bo'lsa dispatch QILMANG — push o'zi workflow ni ishga tushiradi (aks holda dublikat, 2-dekabr). failed bo'lsa sababini tuzatib bir marta qayta yuboring.
- Oxirida log/posted.jsonl ga bir qator: {"date","slot","kind","topic","message_id"} qo'shib push qiling (takrorlanmaslik uchun o'qiladi).
- Muammo bo'lsa (ma'lumot yo'q, xato) — post chiqarmang, sababini log ga yozing.

## DIZAYNLARNI ALMASHTIRISH (egasi, 3-dekabr: "hamma postlar bir xil bo'lib qolyapti" — MAJBURIY)
Bir xil dizayn ketma-ket ikki postda ishlatilmaydi. Oldingi postning dizayn turini log dagi "design" dan tekshiring va log ga yozing.
Turlar: kit/design3/render2.py — hero (yorug' fon + katta doirada emoji/surat), poster (oq fon, emoji ro'yxat),
split (ulkan raqam + oq kartochka), quote (sariq fon, iqtibos); kit/design3/render.py — card (eski to'q sariq kartochka, kamroq ishlating).
Tavsiya: 09:15 hero yoki quote, 12:00 hero (Mr Johns guruhi bo'lsa johns_cut.png bilan), 13:30 split yoki poster, 15:00 poster yoki split,
19:30 card/results. Odam surati FAQAT egasining real surati (hozircha faqat Mr Johns); begona/AI surat yo'q — o'rniga katta emoji.

## 09:15 — Foydali post yoki ta'lim yangiligi
MAJBURIY (egasi, 3-dekabr): avval kit/design3/ideas.md navbatini o'qing, so'ng WebSearch (mode extended) bilan bugungi/kechagi
O'zbekiston ta'lim yangiliklari (uzedu.uz, gazeta.uz, kun.uz, daryo.uz, uzbmb.uz) + dunyo (AI va ta'lim, IELTS, olimpiadalar) ni tekshiring.
Kuchli, odamlarga foydali yangilik bo'lsa — uni chiqaring (manba bilan); bo'lmasa kun iborasi/maslahat. ideas.md ni yangilang.
Eng sara: WebSearch bilan oxirgi 3 kun ichidagi haqiqiy O'zbekiston ta'lim yangiligi (manbasi bilan) YOKI ingliz/rus/matematika bo'yicha
foydali maslahat (masalan "kun iborasi", imtihon sirlari). log dan oxirgi 14 kunni tekshirib takrorlamang.
Rasm: card turi, pill "Ta'lim yangiligi" / "Kun iborasi", title 2 qator, rows = 3–4 qisqa fakt.

## DUSHANBA 08:00 — "Yangi hafta" posti (egasi, 1-dekabr; alohida slot, 09:15 dagi foydali post ham odatdagidek chiqadi)
Hafta boshi uchun ruhlantiruvchi post: "Yangi hafta — yangi imkoniyat / yangi energiya" ruhida.
Tarkibi: 1) qisqa, samimiy motivatsiya (2-3 qator, o'quvchi va ota-onalarga); 2) shu haftaning test jadvali:
Seshanba 19:30 Ingliz tili, Payshanba 19:30 Matematika, Shanba 19:30 Rus tili (TOP-3 ga sertifikat va bepul sinov darsi);
3) haftalik maqsad yoki kichik maslahat (masalan "har kuni 15 daqiqa takrorlash"); 4) "Bepul darsga yozilish" chaqirig'i.
Rasm: card turi, pill "Yangi hafta", title "Yangi<br>hafta", rows = [["Seshanba","Ingliz tili testi · 19:30"],
["Payshanba","Matematika testi · 19:30"],["Shanba","Rus tili testi · 19:30"],["Sovrin","TOP-3 ga sertifikat"]],
foot_left "Yangi energiya!", foot_right "+998935512700". Har hafta motivatsiya matni boshqacha bo'lsin (log dan tekshiring).

## 12:00 — Qabul ochiq
EduTizim `edutizim_groups_list` (state active) — Registon_Academy konnektori. Konnektor YO'Q bo'lsa: kit/design3/groups_snapshot.json
(zaxira; snapshot_date 7 kundan eski bo'lsa ham ishlatish mumkin, lekin log ga "snapshot" deb yozing): kurs Ingliz tili / Rus tili / Matematika, `students` < 4 bo'lgan guruhlar.
log dan oxirgi 7 kunda e'lon qilinmagan guruhni tanlang (navbat: eng kam o'quvchili birinchi).
Kunlar: courseDay.days [2,4,6] = Toq kunlar (Dushanba, Chorshanba, Juma); [3,5,7] = Juft kunlar (Seshanba, Payshanba, Shanba).
Ustoz tajribasi: saytdan (CLAUDE.md tuzatishlari ustun). Daraja: subCourse.name (Beginner, Elementary, Kids Level 1...).
Mr Johns guruhi bo'lsa tayyor rasm: posts/drafts/qabul_johns_beginner_toq_1000.jpg (Beginner, toq kunlar 10:00) — faqat o'sha guruh uchun.
Caption namunasi (2026-11-24 qabul posti, queue/sent/2026-11-24-1200-qabul-edit3.json) bilan bir xil shakl.

## 13:30 — Ustoz bilan tanishuv (Seshanba: viktorina)
Ustoz: saytdagi ustozlardan biri (log da oxirgi 14 kunda bo'lmagan). Rasm: card, pill = fani, title = ism (2 qator),
rows = Tajriba, Yutuqlar (sayt belgi), Guruhlari (EduTizim dan kunlar va soatlar). Ustoz surati YO'Q.
SESHANBA: 13:30 da viktorina — card rasm (pill fan, title "3 ta savol") + sendPhoto, keyin 3 ta sendPoll (type quiz,
is_anonymous true, 4 variant, correct_option_id, explanation ≤200). Fanlar navbat bilan.

## 15:00 — Maslahat posti
Fan kun bo'yicha: Dushanba Ingliz, Seshanba Rus, Chorshanba Matematika, Payshanba Ingliz, Juma Rus, Shanba Matematika, Yakshanba — yo'q.
Mavzu: "Natija to'xtadimi?", "Balingiz o'smayaptimi?", imtihon tuzoqlari, uyda mashq usullari. 3–5 aniq, foydali maslahat.
Rasm: card, pill = fan, title = savol (2 qator), rows = qisqa maslahatlar.

## 17:00 — Izoh uchun savol (egasi, 3-dekabr; har kuni)
Maqsad: obunachilar IZOHDA javob yozsin. Kreativ, qiziqarli, mantiqiy (namuna: "yashirin raqam" illyuziyasi). Turlar navbat bilan:
1) Yashirin raqam/so'z: `python3 kit/design3/illusion.py "<raqam>" img.png` -> render2 puzzle (3 variant, bittasi to'g'ri).
2) Mantiqiy jumboq / topishmoq (javobini python bilan tekshiring). 3) "Qaysi so'z ortiqcha?" (ingliz/rus). 4) Matematik "faqat 1% to'g'ri topadi" misoli.
5) "Qaysi to'g'ri yozilgan?" (inglizcha imlo). 6) Sezgi savoli: "Siz qaysi birini tanlaysiz?" (A/B).
Caption oxirida "Javobingizni izohlarda yozing! To'g'ri javob ertangi postda". Ertasi 17:00 caption boshida kechagi TO'G'RI JAVOB:
"✅ Kechagi javob: ...". Poll qo'yilmaydi (izoh kerak). Ixtiyoriy: tugma yo'q.
QISH (dekabr–fevral): mavzular qishga bog'lansin (❄️ qor, Yangi yil, qishki so'zlar: snowflake, sledge, frost; ruscha снег, мороз, ёлка),
09:15 va 15:00 da ham qishki mavzu bo'lsa yaxshi.

## 19:30 — Test
Jadval: Seshanba Ingliz e'lon; Chorshanba Ingliz natija; Payshanba Matematika e'lon; Juma Matematika natija;
Shanba Rus e'lon; Yakshanba Rus natija; Dushanba — yo'q.
E'lon: quiz bot/quizzes/<YYYYMMDD>.json (id = bugungi sana) KV `registan-test-kv` da `quiz:<id>` bo'lishi shart
(opens bugun 19:30, closes ertaga 19:30, 15 savol, point 2.5, topics). Yo'q bo'lsa — bot/syllabus va oldingi quizlar uslubida yangi
15 savol tuzing (javoblarni ikki marta tekshiring, matematikani python bilan), KV ga va repoga qo'ying.
Rasm: card (pill fan, title "Kunlik<br>test", rows Savollar/Vaqt/Ochiq/Sovrin, foot_left "Test botda", foot_right "Bepul sinov darsi").
Caption: queue/sent/2026-12-01-1930-test-ingliz.json shakli, LEKIN tugma o'rniga caption ichida havola: <a href="https://t.me/RegistanAcademyYordamchiBot?start=test_<id>"><b>🚀 TESTNI BOSHLASH</b></a>
Natija: `python3 kit/design3/results.py <kechagi id> "<Fan>" "<FAN: MAVZU — NATIJALAR>" "Keyingi test: <Kun>, 19:30 — <Fan>" out.jpg cap.json`
(exit 2 = qatnashchi yo'q -> post chiqarmang). Caption = cap.json + footer.
results.py ni FAQAT test yopilgandan keyin (19:30 dan keyin) ishga tushiring: u g'oliblar (TOP-3, kamida 5 to'g'ri) sertifikatlarini
(kit/design3/cert.py) yasab KV ga `cert:<id>:<uid>` va `top:<id>` qilib yozadi. Bot «🎓 Sertifikat olish» bo'limida ularni beradi va
TOP-3 bir marta 🎡 sovg'a barabanini aylantiradi. Sertifikat rasmlarini repoga QO'YMANG (ismlar bor).
Savollar QIYINROQ bo'lsin (egasi, 2-dekabr): ko'p bosqichli masalalar, tenglamalar, foiz, mantiq; tillarda kelishiklar,
fe'l turlari, predloglar, zamonlar — oddiy lug'at ("mushuk ruschada?") emas. Namuna: bot/quizzes/20261203.json, 20261205.json.

## REAL RASMLAR — Pinterest (egasi, 14-dekabr)
Egasi: "postga oid rasmni Pinterestdan yuklab ol, ishlab logo qo'y, Registan Academy yozuvi bo'lsin" (egasi rasmlarga ruxsat olganini aytdi).
`node kit/design3/pinterest.js "<inglizcha so'rov>" $S/pin/<mavzu> 12` -> rasmlarni ko'rib, eng mosini tanlang -> posts/<sana>/pin_*.jpg
-> kit/design3/render3.py (12 layout: 8 ta + behind/fit/vertical/notes; behind uchun obyekti aniq rasm (soat, shaxmat donasi, haykal), so'zni obyekt tepasi orqasiga qo'ying (big_top); sarlavhada *urg'u* va ~chizilgan~; har biri boshqa shrift; navbat bilan, log ga "layout" yozing; namunalar: kit/design3/samples/render3_8_layout.jpg). Eski: render2 "full" turi (egasi, 15-dek: RAMKASIZ — rasm butun kartani egallaydi, pastda qora soya ustida oq yozuv, to'q sariq faqat yorliq/chiziq). "photo" turi (katta to'q sariq blok) ENDI ISHLATILMAYDI.
Kuniga kamida 2–3 post "photo" turida (09:15, 13:30 viktorina, 15:00, 17:00, qabul). Natija/test e'loni o'z shablonida qoladi.
TANLAMANG: begona logo/watermark/username, boshqa o'quv markazi, mashhur personaj (Disney va h.k.), AI odam,
yuzi aniq ko'rinadigan begona odam (ustoz/o'quvchi suratlari faqat egasidan). Mavzuga aniq mos bo'lsin.
AVVAL kit/design3/tayyor.md ni tekshiring — oldindan tayyorlangan rasmlar (egasi, 14-dek).
