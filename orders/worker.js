// Regbooks — kunlik zakazlar xabarnomasi (Cloudflare Worker)
// bito (regbooks.bito.uz) dan kun davomida tushgan buyurtmalarni olib, Telegram guruhiga yuboradi.
//
// Maxfiy sozlamalar (Cloudflare secrets):
//   BITO_PHONE     +998XXXXXXXXX
//   BITO_PASSWORD  bito paroli
//   BITO_USERNAME  regbooks
//   BOT_TOKEN      Telegram bot tokeni
//   GROUP_ID       guruh chat_id (masalan -1001234567890)
//   TRIGGER_SECRET qo'lda ishga tushirish uchun maxfiy so'z
// Oddiy sozlamalar (vars):
//   QUIET_IF_EMPTY  "1" bo'lsa, zakaz bo'lmagan kuni xabar yubormaydi

const API = "https://api.bito.uz/back-api";
const TZ = 5 * 3600 * 1000; // Toshkent UTC+5

const bugun = (t = Date.now()) => new Date(t + TZ).toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const son = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU").replace(/ /g, " ");

const HOLAT = {
  new: "Yangi", accepted: "Qabul qilingan", in_progress: "Jarayonda",
  done: "Bajarildi", canceled: "Bekor qilingan",
};

async function bitoLogin(env) {
  const r = await fetch(`${API}/admin/v2/login`, {
    method: "POST",
    headers: { "content-type": "application/json", lang: "uz", origin: "https://regbooks.bito.uz" },
    body: JSON.stringify({
      phone_number: env.BITO_PHONE,
      password: env.BITO_PASSWORD,
      username: env.BITO_USERNAME || "regbooks",
    }),
  });
  const j = await r.json();
  const token = j?.data?.token;
  if (!token) throw new Error("bito login muvaffaqiyatsiz: " + (j?.message || r.status));
  return token;
}

async function bito(token, path, body) {
  const r = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json", lang: "uz",
      authorization: `Bearer ${token}`, origin: "https://regbooks.bito.uz",
    },
    body: JSON.stringify(body ?? {}),
  });
  const j = await r.json();
  if (j?.code !== 0) throw new Error(`${path}: ${j?.message || r.status}`);
  return j.data;
}

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json();
}

// ---- kunlik hisobot matnini yig'ish ----
export async function hisobot(env, kun) {
  const token = await bitoLogin(env);
  const sahifa = await bito(token, "admin/sale-order/get-paging", { page: 1, limit: 200 });
  const kunlik = (sahifa?.data || []).filter((o) => String(o.date || "").slice(0, 10) === kun);

  if (!kunlik.length) return { bosh: 0, matn: `📦 <b>${kun}</b>\n\nBugun zakaz tushmadi.` };

  const det = await bito(token, "admin/sale-order/get-by-ids", { ids: kunlik.map((o) => o._id) });
  const byId = new Map((det || []).map((d) => [d._id, d]));

  let jamiKitob = 0, jamiSum = 0;
  const qatorlar = kunlik
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((o) => {
      const d = byId.get(o._id) || o;
      const mahsulotlar = d.products || [];
      const kitob = mahsulotlar.reduce((s, p) => s + (p.amount || 0), 0);
      const summa = d.total_price || 0;
      jamiKitob += kitob; jamiSum += summa;
      const vaqt = String(o.date).slice(11, 16);
      return (
        `• <b>${esc(o.customer?.name || "—")}</b> — #${esc(o.uuid)}\n` +
        `   ${son(kitob)} dona · ${mahsulotlar.length} xil nom · ${son(summa)} so'm` +
        ` · ${esc(HOLAT[o.state] || o.state)} · ${esc(vaqt)}`
      );
    });

  const matn =
    `📦 <b>Kunlik zakazlar — ${kun}</b>\n\n` +
    qatorlar.join("\n") +
    `\n\n━━━━━━━━━━━━━━━\n` +
    `Jami: <b>${kunlik.length} ta zakaz</b> · <b>${son(jamiKitob)} dona</b> · <b>${son(jamiSum)} so'm</b>`;

  return { bosh: kunlik.length, matn };
}

async function yubor(env, kun) {
  const { bosh, matn } = await hisobot(env, kun);
  if (!bosh && String(env.QUIET_IF_EMPTY || "") === "1") return { skipped: true };
  const res = await tg(env, "sendMessage", {
    chat_id: env.GROUP_ID, text: matn, parse_mode: "HTML", disable_web_page_preview: true,
  });
  return { bosh, ok: res?.ok === true, xato: res?.description };
}

const sozlangan = (env) => Boolean(env.BITO_PHONE && env.BITO_PASSWORD && env.BOT_TOKEN && env.GROUP_ID);

export default {
  async scheduled(event, env, ctx) {
    if (!sozlangan(env)) return; // sozlamalar to'liq emas — jim turamiz
    ctx.waitUntil(
      yubor(env, bugun()).catch((e) =>
        tg(env, "sendMessage", { chat_id: env.GROUP_ID, text: "⚠️ Zakaz hisoboti chiqmadi: " + e.message })
      )
    );
  },

  // Qo'lda ishga tushirish / sinash:
  //   /chats?key=<TRIGGER_SECRET>                   — guruh chat_id sini topadi
  //   /preview?key=<TRIGGER_SECRET>[&date=...]      — faqat matnni ko'rsatadi
  //   /run?key=<TRIGGER_SECRET>[&date=YYYY-MM-DD]   — guruhga yuboradi
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!env.TRIGGER_SECRET || u.searchParams.get("key") !== env.TRIGGER_SECRET) {
      return new Response("not found", { status: 404 });
    }
    const kun = u.searchParams.get("date") || bugun();
    try {
      if (u.pathname === "/chats") {
        const upd = await tg(env, "getUpdates", { limit: 50 });
        const chats = new Map();
        for (const x of upd?.result || []) {
          const c = x.message?.chat || x.my_chat_member?.chat || x.channel_post?.chat;
          if (c) chats.set(c.id, `${c.id}  —  ${c.title || c.username || c.first_name || ""} (${c.type})`);
        }
        const list = [...chats.values()];
        return new Response(
          list.length
            ? "Topilgan chatlar:\n\n" + list.join("\n") + "\n\nGuruhnikini GROUP_ID ga yozing."
            : "Chat topilmadi. Botni guruhga qo'shing va guruhda bitta xabar yozing, keyin qayta urinib ko'ring.",
          { headers: { "content-type": "text/plain; charset=utf-8" } }
        );
      }
      if (u.pathname === "/preview") {
        const { matn } = await hisobot(env, kun);
        return new Response(matn, { headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      if (u.pathname === "/run") {
        return Response.json(await yubor(env, kun));
      }
      return new Response("not found", { status: 404 });
    } catch (e) {
      return new Response("xato: " + e.message, { status: 500 });
    }
  },
};
