# Zayavka xabarnomasi — `regbooks-orders`

bito (regbooks.bito.uz) dan buyurtmalarni olib, **"Buyurtmalar KITOB"** Telegram guruhiga yuboradi.

Ikki xil xabar:

1. **Har yangi zayavka** — har 5 daqiqada tekshiriladi, yangisi topilsa darhol to'liq shablon bilan tushadi:
   filial nomi, telefon, vaqt, har kitob miqdori, jami dona, summa, holati.
2. **Kunlik yakun** — har kuni soat **19:00 (Toshkent)**: o'sha kungi barcha zayavkalar bitta ro'yxatda va jami.

## Tuzilishi

- Cloudflare Worker `regbooks-orders`, bot: **@regbookszayavkabot**
- Cron: `*/5 * * * *` (yangilar) va `0 14 * * *` UTC = 19:00 Toshkent (kunlik yakun)
- KV `regbooks-orders-kv` — qaysi zayavka yuborilganini eslab qoladi, shuning uchun takror tushmaydi
- bito API: `admin/v2/login` → `admin/sale-order/get-paging` → `admin/sale-order/get-by-ids`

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

Oddiy sozlama (var): `QUIET_IF_EMPTY=1` — zayavka bo'lmagan kuni kunlik yakun yuborilmaydi.

## Qo'lda ishga tushirish

Hammasi `?key=<TRIGGER_SECRET>` bilan.

| Yo'l | Nima qiladi |
|---|---|
| `/last` | oxirgi zayavka shablonini ko'rsatadi — **yubormaydi** |
| `/preview[&date=YYYY-MM-DD]` | kunlik yakun matnini ko'rsatadi — **yubormaydi** |
| `/check` | yangi zayavkalarni tekshirib guruhga yuboradi |
| `/daily[&date=YYYY-MM-DD]` | kunlik yakunni guruhga yuboradi |
| `/chats` | guruh chat_id sini topadi |

Birinchi `/check` da mavjud zayavkalar "yuborilgan" deb belgilanadi va guruhga hech narsa ketmaydi —
shu tufayli ulanganda eski 50 ta zayavka birdan tushib ketmaydi.

## Eslatmalar

- Bot guruhga a'zo bo'lishi kerak; admin bo'lishi shart emas.
- Joylashda `keep_bindings: ["secret_text"]` ishlatilsin, aks holda secretlar o'chib ketadi.
- Bitta zayavkani qayta yuborish kerak bo'lsa: KV dan `posted:<order_id>` kalitini o'chirib, `/check` ni chaqiring.
