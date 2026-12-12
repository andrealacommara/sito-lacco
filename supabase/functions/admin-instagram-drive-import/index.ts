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
import { enforceRateLimit, type RateLimitRule } from "../_shared/rateLimit.ts";

// Import automatico degli export Instagram consegnati da Meta su Google Drive.
//
// Meta crea ogni giorno una cartella `meta-AAAA-Mes-GG-…` nella radice del Drive
// dell'admin (dentro: instagram-<utente>-…/connections/followers_and_following/
// con i JSON già estratti); un Apps Script nel suo account la sposta nella cartella condivisa
// in sola lettura con il service account (IG_DRIVE_FOLDER_ID). Qui:
//   - default: importa gli export nuovi della cartella, dal più vecchio, con la
//     STESSA logica del caricamento manuale (`importExport`), email compresa;
//   - ?task=checks (una volta al giorno): promemoria di rinnovo dell'export
//     programmato e avviso se non arrivano export da giorni.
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
  const units = (await listChildren(token, folderId)).filter(
    (f) => f.mimeType === FOLDER_MIME || /\.zip$/i.test(f.name),
  );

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
    const result =
      task === "checks" ? await runChecks(sql) : await runImport(sql);

    return jsonResponse({ ok: true, ...result }, 200, origin);
  } catch (e) {
    console.error("drive-import failed:", e);

    return jsonResponse({ ok: false, error: String(e) }, 500, origin);
  }
});
