import { corsHeaders, jsonResponse } from "../_shared/clients.ts";
import { verifyAdmin } from "../_shared/auth.ts";
import { enforceRateLimit, type RateLimitRule } from "../_shared/rateLimit.ts";
import { getSql } from "../_shared/db.ts";
import {
  envTokenCandidate,
  envUpgradeCandidate,
  fetchAccount,
  fetchAccountInsights,
  fetchFollowerDemographics,
  fetchRecentMedia,
  fetchStories,
  getAccessToken,
  IG_TOKEN_INVALID_MESSAGE,
  isTokenInvalid,
  persistToken,
  refreshIfNeeded,
  tokenExpiry,
} from "../_shared/instagram.ts";
import { sendInstagramDigest } from "../_shared/email.ts";

// Cron giornaliero (06:00 UTC) + reminder settimanale (?task=reminder).
// Auth: header x-cron-secret == segreto nel Vault (`ig_cron_secret`, letto via DB)
// OPPURE verifyAdmin (trigger manuale dall'admin). verify_jwt=false in config.toml:
// l'auth è interna. Unica fonte del segreto = il Vault, condivisa col job pg_cron.

type Caller = "cron" | "admin" | null;

async function authorized(
  req: Request,
  sql: ReturnType<typeof getSql>,
): Promise<Caller> {
  const provided = req.headers.get("x-cron-secret");

  if (provided) {
    try {
      const rows = await sql<{ decrypted_secret: string }[]>`
        select decrypted_secret from vault.decrypted_secrets
        where name = 'ig_cron_secret'
      `;

      if (rows[0]?.decrypted_secret && provided === rows[0].decrypted_secret) {
        return "cron";
      }
    } catch {
      // se il Vault non è leggibile, si ripiega sull'auth admin
    }
  }

  return (await verifyAdmin(req)) ? "admin" : null;
}

// Tutte le letture Graph di uno snapshot. fetchAccount è la prima e l'unica che
// propaga gli errori di token (le altre sono best-effort): un token invalido
// emerge qui, prima di lanciare il resto. Le letture successive sono
// indipendenti e partono in parallelo.
async function collect(token: string) {
  const account = await fetchAccount(token);
  // Storie vive ora (best-effort): convivono coi post in media_insights,
  // distinte da media_type = 'STORY'.
  const [insights, demographics, media, stories] = await Promise.all([
    fetchAccountInsights(token),
    fetchFollowerDemographics(token),
    fetchRecentMedia(token),
    fetchStories(token),
  ]);

  if (Object.keys(demographics).length) insights.demographics = demographics;

  return { account, insights, allMedia: [...media, ...stories] };
}

// `authorized()` interroga il Vault appena vede un `x-cron-secret`, quindi ogni
// richiesta con un header inventato costa una decrypt sul pooler. Il limiter va
// perciò PRIMA dell'auth, non dopo. La soglia è larghissima rispetto all'uso reale:
// il cron passa di qui due volte al giorno, i trigger manuali sono sporadici.
const RULES: RateLimitRule[] = [
  { name: "ig-snapshot-ip", limit: 30, windowSeconds: 3600, scope: "ip" },
];

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  // Sia il cron (pg_net) sia il trigger manuale usano POST.
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Metodo non valido" }, 405, origin);
  }

  const limited = await enforceRateLimit(req, RULES, origin);

  if (limited) return limited;

  const sql = getSql();

  const caller = await authorized(req, sql);

  if (!caller) {
    return jsonResponse({ ok: false, error: "Non autorizzato" }, 401, origin);
  }

  const task = new URL(req.url).searchParams.get("task");

  // Promemoria settimanale: nessuna chiamata Graph, solo l'email.
  if (task === "reminder") {
    try {
      await sendInstagramDigest({ kind: "reminder" });

      return jsonResponse({ ok: true, task: "reminder" }, 200, origin);
    } catch (e) {
      return jsonResponse({ ok: false, error: String(e) }, 500, origin);
    }
  }

  try {
    const tokenState = await getAccessToken(sql);
    const stored = await refreshIfNeeded(sql, tokenState);
    // Migrazione: un token del login unificato nel secret ha la precedenza su
    // quello Instagram Login ancora in DB.
    const token = envUpgradeCandidate(stored) ?? stored;

    let data: Awaited<ReturnType<typeof collect>>;

    try {
      data = await collect(token);
      if (token !== stored) {
        await persistToken(sql, token, await tokenExpiry(token));
      }
    } catch (e) {
      // Token in DB invalidato: se il secret IG_GRAPH_TOKEN è stato aggiornato
      // con un token nuovo, lo si prova e, se funziona, diventa quello in DB.
      const candidate = isTokenInvalid(e) ? envTokenCandidate(token) : null;

      if (!candidate) throw e;
      data = await collect(candidate);
      await persistToken(sql, candidate, await tokenExpiry(candidate));
    }

    const { account, insights, allMedia } = data;

    // Snapshot account (idempotente per giorno).
    await sql`
      insert into instagram.account_snapshots
        (captured_at, followers_count, follows_count, media_count, insights)
      values
        (current_date, ${account.followers_count}, ${account.follows_count},
         ${account.media_count}, ${sql.json(insights)})
      on conflict (captured_at) do update
        set followers_count = excluded.followers_count,
            follows_count   = excluded.follows_count,
            media_count     = excluded.media_count,
            insights        = excluded.insights
    `;

    // Report post + storie (serie storica, idempotente per giorno). Un solo
    // statement per tutti i media (jsonb_to_recordset) invece di un insert per
    // riga: ogni round-trip sul pooler costa. Dedup per ig_media_id perché
    // ON CONFLICT non può toccare due volte la stessa riga nello stesso statement.
    const rows = [...new Map(allMedia.map((m) => [m.ig_media_id, m])).values()];

    if (rows.length) {
      await sql`
        insert into instagram.media_insights
          (ig_media_id, captured_at, media_type, permalink, caption, posted_at,
           likes, comments, saves, shares, reach, views,
           thumbnail_url, media_url, insights)
        select
          r.ig_media_id, current_date, r.media_type, r.permalink, r.caption,
          r.posted_at, r.likes, r.comments, r.saves, r.shares, r.reach, r.views,
          r.thumbnail_url, r.media_url, r.insights
        from jsonb_to_recordset(${sql.json(rows)}) as r(
          ig_media_id text, media_type text, permalink text, caption text,
          posted_at timestamptz, likes int, comments int, saves int, shares int,
          reach int, views int, thumbnail_url text, media_url text,
          insights jsonb
        )
        on conflict (ig_media_id, captured_at) do update
          set likes = excluded.likes, comments = excluded.comments,
              saves = excluded.saves, shares = excluded.shares,
              reach = excluded.reach, views = excluded.views,
              caption = excluded.caption, permalink = excluded.permalink,
              thumbnail_url = excluded.thumbnail_url,
              media_url = excluded.media_url, insights = excluded.insights
      `;
    }

    // Alert calo netto: confronto con lo snapshot precedente.
    const prev = await sql<{ followers_count: number }[]>`
      select followers_count from instagram.account_snapshots
      where captured_at < current_date
      order by captured_at desc limit 1
    `;

    let alertSent = false;

    if (prev[0] && account.followers_count < prev[0].followers_count) {
      const delta = account.followers_count - prev[0].followers_count;

      await sendInstagramDigest({
        kind: "drop",
        followers: account.followers_count,
        delta,
        date: new Date().toLocaleDateString("it-IT"),
      });
      alertSent = true;
    }

    return jsonResponse(
      {
        ok: true,
        followers: account.followers_count,
        mediaTracked: allMedia.length,
        alertSent,
      },
      200,
      origin,
    );
  } catch (e) {
    if (isTokenInvalid(e)) {
      // Dal cron nessuno vede la risposta: avvisa via email (best-effort).
      if (caller === "cron") {
        await sendInstagramDigest({ kind: "token" }).catch(() => {});
      }

      return jsonResponse(
        {
          ok: false,
          code: "ig_token_invalid",
          error: IG_TOKEN_INVALID_MESSAGE,
        },
        502,
        origin,
      );
    }

    return jsonResponse({ ok: false, error: String(e) }, 500, origin);
  }
});
