// Notifiche private all'admin via bot Telegram.
//
// Il bot scrive SOLO alla chat in TELEGRAM_CHAT_ID (quella dell'admin): nessun
// altro destinatario è possibile, anche se qualcuno avvia il bot. Secret:
// TELEGRAM_BOT_TOKEN (da @BotFather) e TELEGRAM_CHAT_ID. Se mancano, le funzioni
// che notificano ripiegano sull'email.

const API = "https://api.telegram.org";

export function telegramConfigured(): boolean {
  return !!(
    Deno.env.get("TELEGRAM_BOT_TOKEN") && Deno.env.get("TELEGRAM_CHAT_ID")
  );
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function call(method: string, body: Record<string, unknown>) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");

  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not set");
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean;
    result?: unknown;
    description?: string;
  } | null;

  if (!res.ok || !json?.ok) {
    // Mai il token nei messaggi d'errore: si riporta solo la descrizione.
    throw new Error(`Telegram ${method} ${res.status}: ${json?.description}`);
  }

  return json.result;
}

// Testo in HTML di Telegram (solo <b>, <i>, <a>, <code>): chi chiama fa l'escape.
export async function sendTelegram(html: string): Promise<void> {
  const chatId = Deno.env.get("TELEGRAM_CHAT_ID");

  if (!chatId) throw new Error("TELEGRAM_CHAT_ID not set");
  await call("sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  });
}

// Solo per la configurazione: le chat private che hanno scritto al bot, per
// ricavare il chat_id dell'admin dopo il suo /start.
export async function recentPrivateChats(): Promise<
  { id: number; username: string | null; firstName: string | null }[]
> {
  const updates = (await call("getUpdates", { limit: 50 })) as {
    message?: {
      chat?: {
        id: number;
        type: string;
        username?: string;
        first_name?: string;
      };
    };
  }[];
  const chats = new Map<
    number,
    { id: number; username: string | null; firstName: string | null }
  >();

  for (const u of updates) {
    const c = u.message?.chat;

    if (c?.type === "private") {
      chats.set(c.id, {
        id: c.id,
        username: c.username ?? null,
        firstName: c.first_name ?? null,
      });
    }
  }

  return [...chats.values()];
}
