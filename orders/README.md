# Kunlik zakazlar xabarnomasi — `regbooks-orders`

bito (regbooks.bito.uz) dan kun davomida tushgan buyurtmalarni olib, har kuni Telegram guruhiga yuboradi.

- Cloudflare Worker, cron: `0 14 * * *` UTC = **19:00 Toshkent**.
- Ma'lumot manbai: `api.bito.uz/back-api` — `admin/v2/login` → `admin/sale-order/get-paging` → `admin/sale-order/get-by-ids`.
- Xabarda: filial nomi, zakaz raqami, dona soni, nomlar soni, summa, holati, vaqti; pastda kunlik jami.

## Maxfiy sozlamalar (Cloudflare secrets — repoga yozilmaydi)

| Nom | Nima |
|---|---|
| `BITO_PHONE` | bito telefon raqami, `+998...` ko'rinishida |
| `BITO_PASSWORD` | bito paroli |
| `BITO_USERNAME` | `regbooks` |
| `BOT_TOKEN` | guruhga yozadigan Telegram bot tokeni |
| `GROUP_ID` | guruh `chat_id` (supergroup uchun `-100...` bilan boshlanadi) |
| `TRIGGER_SECRET` | qo'lda ishga tushirish uchun maxfiy so'z |

Oddiy sozlama (var): `QUIET_IF_EMPTY=1` — zakaz bo'lmagan kuni xabar yuborilmaydi.

## Sinash va qo'lda yuborish

```bash
curl "https://<worker>.workers.dev/preview?key=<TRIGGER_SECRET>"
```

```bash
curl "https://<worker>.workers.dev/run?key=<TRIGGER_SECRET>&date=2026-12-01"
```

`preview` faqat matnni qaytaradi, guruhga hech narsa yubormaydi. `date` berilmasa — bugungi kun.

## Eslatmalar

- Bot guruhga a'zo bo'lishi kerak; admin bo'lishi shart emas.
- Worker har safar bito ga o'zi kiradi, token saqlanmaydi — parol o'zgarsa, `BITO_PASSWORD` ni yangilash kifoya.
- Joylashda `keep_bindings: ["secret_text"]` ishlatilsin, aks holda secretlar o'chib ketadi.
