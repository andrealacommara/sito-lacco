import { corsHeaders, jsonResponse } from "../_shared/clients.ts";
import { cronOrAdmin } from "../_shared/cronAuth.ts";
import { getSql } from "../_shared/db.ts";
import { sendInstagramDigest } from "../_shared/email.ts";
import {
  downloadFile,
  type DriveFile,
  FOLDER_MIME,
  getDriveAccessToken,
  listChildren,
  listFilesRecursive,
} from "../_shared/googleDrive.ts";
import {
  type ExportEntry,
  isCandidatePath,
  parseExportEntries,
  zipEntries,
} from "../_shared/instagramExportParse.ts";
import { importExport, normalizeExport } from "../_shared/instagramImport.ts";
import { unfollowersTelegramHtml } from "../_shared/instagramNotify.ts";
import { enforceRateLimit, type RateLimitRule } from "../_shared/rateLimit.ts";
import { recentPrivateChats, sendTelegram } from "../_shared/telegram.ts";

// Import automatico degli export Instagram consegnati da Meta su Google Drive.
//
// Meta crea una cartella `meta-AAAA-Mes-GG-…` nella radice del Drive dell'admin e
// ci aggiunge ogni giorno una sottocartella instagram-<utente>-AAAA-MM-GG-…/
// (connections/followers_and_following/ con i JSON già estratti); un Apps Script
// nel suo account la sposta nella cartella condivisa in sola lettura con il
// service account (IG_DRIVE_FOLDER_ID). Ogni sottocartella è un export. Qui:
//   - default: importa gli export nuovi della cartella, dal più vecchio, con la
//     STESSA logica del caricamento manuale (`importExport`), email compresa;
//   - ?task=checks (una volta al giorno): promemoria di rinnovo dell'export
//     programmato e avviso se non arrivano export da giorni;
//   - ?task=monthly (il 1° del mese): riepilogo email degli unfollower del mese
//     precedente, solo se ce ne sono;
//   - ?task=telegram-setup / telegram-test: configurazione del bot Telegram.
// Auth: x-cron-secret dal Vault oppure admin (trigger manuale).

type Db = ReturnType<typeof getSql>;

const RULES: RateLimitRule[] = [
  { name: "ig-drive-import-ip", limit: 30, windowSeconds: 3600, scope: "ip" },
];

// Export per esecuzione: recupera un arretrato di qualche giorno senza
// rischiare il timeout della funzione.
const MAX_IMPORTS_PER_RUN = 3;
// Meta carica i file uno alla volta: una cartella senza follower più giovane di
// così si ritenta al giro successivo invece di essere scartata.
const INCOMPLETE_GRACE_MS = 24 * 60 * 60 * 1000;
// Meta carica i file della cartella uno alla volta (decine di secondi): un export
// più giovane di così si lascia al giro successivo, per non importare una lista
// a metà.
const MIN_AGE_MS = 30 * 60 * 1000;
const MAX_ZIP_BYTES = 100 * 1024 * 1024;

const RENEWAL_REMINDER_DAYS = [30, 7, 1];
const STALE_ALERT_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

// ====== IMPORT ====== //

// File di un export (cartella o ZIP singolo) come elenco astratto per il parser.
async function exportEntries(
  token: string,
  unit: DriveFile,
): Promise<ExportEntry[]> {
  const files =
    unit.mimeType === FOLDER_MIME
      ? await listFilesRecursive(token, unit.id)
      : [{ ...unit, path: unit.name }];
  const entries: ExportEntry[] = [];

  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      if (Number(f.size ?? 0) > MAX_ZIP_BYTES) continue;
      entries.push(...(await zipEntries(await downloadFile(token, f.id))));
    } else if (isCandidatePath(f.path)) {
      entries.push({
        path: f.path,
        text: async () =>
          new TextDecoder().decode(await downloadFile(token, f.id)),
      });
    }
  }

  return entries;
}

// Meta non crea una cartella `meta-…` nuova per ogni export: riusa la stessa e
// ci aggiunge ogni giorno una sottocartella `instagram-<utente>-AAAA-MM-GG-…`.
// L'unità da importare è quindi la sottocartella `instagram-*`; una cartella
// senza sottocartelle `instagram-*` (o uno ZIP) resta un export unico.
async function exportUnits(
  token: string,
  folderId: string,
): Promise<DriveFile[]> {
  const units: DriveFile[] = [];

  for (const f of await listChildren(token, folderId)) {
    if (f.mimeType === FOLDER_MIME) {
      const daily = (await listChildren(token, f.id)).filter(
        (c) => c.mimeType === FOLDER_MIME && /^instagram-/i.test(c.name),
      );

      units.push(...(daily.length > 0 ? daily : [f]));
    } else if (/\.zip$/i.test(f.name)) {
      units.push(f);
    }
  }

  // Dal più vecchio: l'ordine cronologico conta per il diff.
  return units.sort(
    (a, b) =>
      new Date(a.createdTime).getTime() - new Date(b.createdTime).getTime(),
  );
}

async function record(
  sql: Db,
  unit: DriveFile,
  status: "imported" | "empty" | "older",
  snapshotId: number | null = null,
  unfollowers: number | null = null,
) {
  await sql`
    insert into instagram.drive_imports
      (drive_id, name, exported_at, status, snapshot_id, unfollowers)
    values
      (${unit.id}, ${unit.name}, ${unit.createdTime}, ${status},
       ${snapshotId}, ${unfollowers})
    on conflict (drive_id) do nothing
  `;
}

async function runImport(sql: Db) {
  const folderId = Deno.env.get("IG_DRIVE_FOLDER_ID");

  if (!folderId) throw new Error("IG_DRIVE_FOLDER_ID not set");

  const token = await getDriveAccessToken();
  const units = await exportUnits(token, folderId);

  const done = await sql<{ drive_id: string }[]>`
    select drive_id from instagram.drive_imports
  `;
  const seen = new Set(done.map((r) => r.drive_id));
  const pending = units.filter((u) => !seen.has(u.id));

  const results: {
    name: string;
    status: string;
    unfollowers?: number;
    partial?: boolean;
  }[] = [];

  for (const unit of pending.slice(0, MAX_IMPORTS_PER_RUN)) {
    if (Date.now() - new Date(unit.createdTime).getTime() < MIN_AGE_MS) {
      results.push({ name: unit.name, status: "too-recent" });
      break;
    }

    // Un export più vecchio dell'ultimo snapshot (es. dopo un caricamento
    // manuale) farebbe un diff all'indietro: lo si salta.
    const latest = await sql<{ captured_at: Date }[]>`
      select captured_at from instagram.follower_snapshots
      order by captured_at desc limit 1
    `;

    if (latest[0] && new Date(unit.createdTime) <= latest[0].captured_at) {
      await record(sql, unit, "older");
      results.push({ name: unit.name, status: "older" });
      continue;
    }

    const parsed = await parseExportEntries(await exportEntries(token, unit));
    const { followers, following } = normalizeExport(
      parsed.followers,
      parsed.following,
    );

    if (followers.length === 0) {
      const age = Date.now() - new Date(unit.createdTime).getTime();

      if (age < INCOMPLETE_GRACE_MS) {
        results.push({ name: unit.name, status: "incomplete" });
        // Gli export successivi aspettano: l'ordine cronologico conta per il diff.
        break;
      }
      await record(sql, unit, "empty");
      results.push({ name: unit.name, status: "empty" });
      continue;
    }

    const result = await importExport(sql, followers, following);

    await record(
      sql,
      unit,
      "imported",
      result.snapshotId,
      result.unfollowers.length,
    );
    results.push({
      name: unit.name,
      status: "imported",
      unfollowers: result.unfollowers.length,
      partial: result.partial,
    });
  }

  return { pending: pending.length, results };
}

// ====== CHECKS ====== //

const itDate = (d: Date) => d.toLocaleDateString("it-IT");

async function runChecks(sql: Db) {
  const sent: string[] = [];

  const cfg = await sql<{ drive_export_expires_on: Date | null }[]>`
    select drive_export_expires_on from instagram.app_config where id = 1
  `;
  const expiresOn = cfg[0]?.drive_export_expires_on;

  if (expiresOn) {
    const daysLeft = Math.ceil(
      (new Date(expiresOn).getTime() - Date.now()) / DAY_MS,
    );

    if (RENEWAL_REMINDER_DAYS.includes(daysLeft)) {
      await sendInstagramDigest({
        kind: "export_renewal",
        daysLeft,
        expiresOn: itDate(new Date(expiresOn)),
      });
      sent.push("export_renewal");
    }
  }

  // Avviso dopo STALE_ALERT_DAYS giorni senza export, poi una volta a settimana.
  // Nessun avviso finché non è mai arrivato niente (configurazione non finita).
  const last = await sql<{ exported_at: Date | null }[]>`
    select max(exported_at) as exported_at from instagram.drive_imports
  `;
  const lastAt = last[0]?.exported_at;

  if (lastAt) {
    const days = Math.floor((Date.now() - new Date(lastAt).getTime()) / DAY_MS);

    if (days >= STALE_ALERT_DAYS && (days - STALE_ALERT_DAYS) % 7 === 0) {
      await sendInstagramDigest({
        kind: "export_stale",
        days,
        lastDate: itDate(new Date(lastAt)),
      });
      sent.push("export_stale");
    }
  }

  return { sent };
}

// ====== MONTHLY ====== //

// Riepilogo email del mese solare precedente (ora italiana), con le stesse
// esclusioni della dashboard: niente account spariti o segnati non disponibili.
async function runMonthly(sql: Db) {
  const rows = await sql<
    { username: string; was_following_since: Date | null; period: string }[]
  >`
    with bounds as (
      select
        (date_trunc('month', now() at time zone 'Europe/Rome') - interval '1 month')
          at time zone 'Europe/Rome' as from_ts,
        date_trunc('month', now() at time zone 'Europe/Rome')
          at time zone 'Europe/Rome' as to_ts
    )
    select e.username, e.was_following_since,
           to_char(b.from_ts at time zone 'Europe/Rome', 'YYYY-MM') as period
    from instagram.unfollow_events_classified e, bounds b
    where e.detected_at >= b.from_ts and e.detected_at < b.to_ts
      and not e.vanished and not e.marked_unavailable
    order by e.detected_at
  `;

  if (rows.length === 0) return { sent: false, unfollowers: 0 };

  const gainedRows = await sql<{ n: number }[]>`
    select count(*)::int as n from instagram.follow_events
    where detected_at >= (date_trunc('month', now() at time zone 'Europe/Rome') - interval '1 month') at time zone 'Europe/Rome'
      and detected_at < date_trunc('month', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome'
  `;
  const [year, month] = rows[0].period.split("-").map(Number);
  const period = new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString(
    "it-IT",
    { month: "long", year: "numeric" },
  );

  await sendInstagramDigest({
    kind: "unfollowers",
    date: new Date().toLocaleDateString("it-IT"),
    period,
    gained: gainedRows[0]?.n ?? 0,
    lost: rows.map((r) => ({
      username: r.username,
      since: r.was_following_since
        ? new Date(r.was_following_since).toLocaleDateString("it-IT")
        : null,
    })),
  });

  return { sent: true, unfollowers: rows.length };
}

// ====== HANDLER ====== //

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Metodo non valido" }, 405, origin);
  }

  const limited = await enforceRateLimit(req, RULES, origin);

  if (limited) return limited;

  const sql = getSql();

  if (!(await cronOrAdmin(req, sql))) {
    return jsonResponse({ ok: false, error: "Non autorizzato" }, 401, origin);
  }

  const task = new URL(req.url).searchParams.get("task");

  try {
    let result: Record<string, unknown>;

    if (task === "checks") result = await runChecks(sql);
    else if (task === "monthly") result = await runMonthly(sql);
    else if (task === "telegram-setup") {
      // Chat private che hanno scritto al bot: serve a leggere il chat_id
      // dell'admin dopo il suo /start, da salvare nel secret TELEGRAM_CHAT_ID.
      result = { chats: await recentPrivateChats() };
    } else if (task === "telegram-test") {
      await sendTelegram(
        "✅ Bot collegato: qui arriveranno gli unfollower di Instagram.",
      );
      result = { sent: true };
    } else if (task === "telegram-sample") {
      // Anteprima del formato reale della notifica, con dati di esempio.
      await sendTelegram(
        "🧪 <i>Messaggio di prova, dati di esempio</i>\n\n" +
          unfollowersTelegramHtml(
            [
              { username: "instagram", since: "03/05/2024" },
              { username: "creators", since: null },
            ],
            3,
          ),
      );
      result = { sent: true };
    } else result = await runImport(sql);

    return jsonResponse({ ok: true, ...result }, 200, origin);
  } catch (e) {
    console.error("drive-import failed:", e);

    return jsonResponse({ ok: false, error: String(e) }, 500, origin);
  }
});
