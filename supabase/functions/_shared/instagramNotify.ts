import { sendInstagramDigest } from "./email.ts";
import { escapeHtml, sendTelegram, telegramConfigured } from "./telegram.ts";

// Notifica degli unfollower rilevati da un import. Canale principale: il bot
// Telegram privato dell'admin. L'email resta come riepilogo mensile e come
// ripiego se Telegram non è configurato o non risponde, così nessun avviso va
// perso.

export type LostFollower = { username: string; since: string | null };

export function unfollowersTelegramHtml(
  lost: LostFollower[],
  gained: number,
): string {
  const lines = lost.map((u) => {
    const name = escapeHtml(u.username);
    const since = u.since ? ` · ti seguiva dal ${escapeHtml(u.since)}` : "";

    return `• <a href="https://www.instagram.com/${encodeURIComponent(u.username)}/">@${name}</a>${since}`;
  });
  const head =
    lost.length === 1
      ? "📉 <b>1 unfollower</b>"
      : `📉 <b>${lost.length} unfollower</b>`;
  const gainedLine =
    gained > 0
      ? `\n\n➕ ${gained} ${gained === 1 ? "nuovo follower" : "nuovi follower"}`
      : "";

  return `${head}\n\n${lines.join("\n")}${gainedLine}\n\n<a href="https://lacco.it/admin">Apri la dashboard</a>`;
}

export async function notifyUnfollowers(
  lost: LostFollower[],
  gained: number,
): Promise<"telegram" | "email"> {
  if (telegramConfigured()) {
    try {
      await sendTelegram(unfollowersTelegramHtml(lost, gained));

      return "telegram";
    } catch (e) {
      console.error("notifyUnfollowers: telegram failed, email fallback:", e);
    }
  }
  await sendInstagramDigest({
    kind: "unfollowers",
    date: new Date().toLocaleDateString("it-IT"),
    gained,
    lost,
  });

  return "email";
}
