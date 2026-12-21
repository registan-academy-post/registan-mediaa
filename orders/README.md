# Zayavka xabarnomasi — `regbooks-orders`

bito (regbooks.bito.uz) dan buyurtmalarni olib, **"Buyurtmalar KITOB"** Telegram guruhiga yuboradi.

Uch xil xabar:

1. **Har yangi zayavka** → **guruhga**. Har 5 daqiqada tekshiriladi, yangisi topilsa darhol to'liq shablon bilan tushadi:
   filial nomi, telefon, vaqt, har kitob miqdori, jami dona, summa, holati.
2. **Kunlik yakun** → **shaxsiy chatga**. Har kuni soat **19:00 (Toshkent)**: o'sha kungi barcha zayavkalar bitta ro'yxatda va jami.
3. **Ombor qoldig'i** → **shaxsiy chatga**. Har kuni soat **20:00 (Toshkent)**: hamma kitob miqdori **Excel (.xlsx)** fayl bo'lib
   tushadi, xabar matnida esa **100 donadan kam** qolganlar ro'yxati (tugaganlar alohida, oz qolganlar alohida).

> **Kechki ikkala hisobot guruhga tushmaydi.** Ular faqat shaxsiy chatlarga ketadi — obuna ro'yxati
> (KV `obuna`) va adminlar (KV `adminlar` + `ADMINS` secret). Hech kim topilmasa, hisobot yo'qolib
> ketmasin deb guruhga yuboriladi. Cron xatolari ham shu ro'yxatga boradi, guruhga emas.
> Guruhda faqat zayavka xabarlari qoladi.

## Tuzilishi

- Cloudflare Worker `regbooks-orders`, bot: **@regbookszayavkabot**
- Cron: `*/5 * * * *` (yangilar), `0 14 * * *` UTC = 19:00 Toshkent (kunlik yakun),
  `0 15 * * *` UTC = 20:00 Toshkent (ombor qoldig'i + Excel)
- KV `regbooks-orders-kv` — qaysi zayavka yuborilganini eslab qoladi, shuning uchun takror tushmaydi
- bito API: `admin/v2/login` → `admin/sale-order/get-paging` → `admin/sale-order/get-by-ids`;
  qoldiq uchun `admin/goods/get-choose/with-quantity`
- `ombor.js` — qoldiqni omborlar kesimida hisoblaydi, `xlsx.js` — tashqi kutubxonasiz Excel fayl yasaydi

Worker har safar bito ga o'zi kiradi — token saqlanmaydi. Parol o'zgarsa `BITO_PASSWORD` ni yangilash kifoya.

## Maxfiy sozlamalar (Cloudflare secrets — repoga yozilmaydi)

| Nom | Nima |
|---|---|
| `BITO_PHONE` | bito telefon raqami, `+998...` |
| `BITO_PASSWORD` | bito paroli |
| `BITO_USERNAME` | `regbooks` |
| `BOT_TOKEN` | Telegram bot tokeni |
| `GROUP_ID` | guruh chat_id |
| `TRIGGER_SECRET` | qo'lda ishga tushirish uchun kalit |
| `ADMINS` | vergul bilan ajratilgan Telegram ID lar (ixtiyoriy) |
| `ADMIN_KOD` | `/admin <kod>` uchun kod — birinchi yozgan odam admin bo'ladi |

Oddiy sozlama (var): `QUIET_IF_EMPTY=1` — zayavka bo'lmagan kuni kunlik yakun yuborilmaydi.

## Qo'lda ishga tushirish

Hammasi `?key=<TRIGGER_SECRET>` bilan.

| Yo'l | Nima qiladi |
|---|---|
| `/last` | oxirgi zayavka shablonini ko'rsatadi — **yubormaydi** |
| `/preview[&date=YYYY-MM-DD]` | kunlik yakun matnini ko'rsatadi — **yubormaydi** |
| `/check` | yangi zayavkalarni tekshirib guruhga yuboradi |
| `/daily[&date=YYYY-MM-DD]` | kunlik yakunni hisobot oluvchilarga yuboradi |
| `/ombor` | kam qolgan kitoblar matnini ko'rsatadi — **yubormaydi** |
| `/qorovul[&quruq=1]` | ombordagi yangi savdo va qurilmalarni tekshiradi; `quruq=1` — yubormaydi |
| `/omborxls[&kimga=<chat_id>]` | qoldiq matnini va Excel faylni yuboradi — `kimga` berilsa faqat o'sha chatga |
| `/chats` | guruh chat_id sini topadi |

Birinchi `/check` da mavjud zayavkalar "yuborilgan" deb belgilanadi va guruhga hech narsa ketmaydi —
shu tufayli ulanganda eski 50 ta zayavka birdan tushib ketmaydi.

## Qorovul — ombordagi tranzaksiya va qurilmalar

Har 5 daqiqada (zayavka tekshiruvi bilan birga) `qorovul.js` ikki narsani ko'radi:

1. **Asosiy ombor (Shirin)** dagi yangi savdo (`admin/trade/get-paging`) — hujjat raqami,
   **kim kiritgani**, mijoz, summa, vaqt, holati.
2. **bito ga ulangan qurilmalar** (`admin/settings/device/get-paging`) — yangi qurilma qo'shilsa
   yoki holati/IMEI si o'zgarsa (masalan `blocked` → `approved`).

Xabar faqat shaxsiy chatlarga ketadi (hisobot oluvchilar ro'yxati), guruhga emas.
Birinchi ishga tushganda mavjud savdo va qurilmalar jimgina belgilanadi — eski 2900 ta savdo tushmaydi.
KV: `sv:<tradeId>` (90 kun), `qr:<deviceId>`, `qorovul_seeded`.

### Nimani ko'ra olmaydi

bito API si **qaysi kompyuterdan kirilganini ko'rsatmaydi**: IP, brauzer yoki sessiya jurnali yo'q.
`created_by` faqat qaysi *hisob* ekanini aytadi — birov egasining hisobiga kirsa, baribir egasining
ismi chiqadi. Shuning uchun qorovul har bir tranzaksiyani xabar qiladi: egasi o'zi qilmaganini
darhol payqaydi. `admin/settings/web-hook` (bito ning o'z xabarnomasi) uchun **"boss" roli** kerak —
hozirgi hisobda ruxsat yo'q (403).

## Botdagi buyruqlar (shaxsiy chat)

| Buyruq | Kim uchun | Nima qiladi |
|---|---|---|
| `/start` | hamma | filiallar bo'limi |
| `/id` | hamma | o'z Telegram ID sini ko'rsatadi |
| `/admin <kod>` | bir marta | `ADMIN_KOD` to'g'ri bo'lsa, yozgan odamni admin qiladi. KV `adminlar` bo'sh bo'lgandagina ishlaydi — ya'ni faqat bitta odam shu yo'l bilan admin bo'la oladi |
| `/hisobot` | admin | ombor qoldig'ini **shu chatga** yuboradi |
| `/obuna` | admin | har kuni 20:00 da qoldiq shu chatga ham tushadi (KV `obuna`) |
| `/obunabekor` | admin | shaxsiy yuborishni to'xtatadi, guruhga ketaveradi |

Admin ID lari ikki joydan o'qiladi: `ADMINS` secret va KV dagi `adminlar` ro'yxati.

## Ombor qoldig'i haqida

bito da bir nechta ombor bor, qoldiq shular kesimida chiqadi:

| Ombor | Hisobda |
|---|---|
| Asosiy ombor (Shirin) | **sotuvda** |
| Asosiy ombor (Solnichniy) | **sotuvda** |
| Asosiy ombor (Academiya) | **sotuvda** |
| Asosiy ombor (Ishlab chiqarish) | alohida ustun — "Bosmaxonada" |
| Nuqsonlar ombori (Nashiryot) | alohida ustun — "Nuqson", sotuvga qo'shilmaydi |

"JAMI (sotuvda)" ustuni — shu uchta sotuv ombori yig'indisi; "100 tadan kam" shu ustun bo'yicha sanaladi.
Chegarani o'zgartirish kerak bo'lsa `ombor.js` dagi `CHEGARA` ni tahrirlash kifoya.
`To'lov` kabi xizmat yozuvlari (`is_product: false`) hisobga olinmaydi.

## Eslatmalar

- Bot guruhga a'zo bo'lishi kerak; admin bo'lishi shart emas.
- Joylashda `keep_bindings: ["secret_text"]` ishlatilsin, aks holda secretlar o'chib ketadi.
- Bitta zayavkani qayta yuborish kerak bo'lsa: KV dan `posted:<order_id>` kalitini o'chirib, `/check` ni chaqiring.
