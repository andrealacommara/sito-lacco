import type postgres from "https://esm.sh/postgres@3.4.5";

// Instagram Graph API. Due setup Meta supportati, scelti dal tipo di token:
// - "Instagram API with Unified Login" (consigliato, unico con nuove feature):
//   host graph.facebook.com, token "Business Integration System User" (EAA…),
//   permessi instagram_basic + instagram_manage_insights. Nessun ig_refresh_token:
//   la scadenza reale si legge da debug_token (spesso "mai").
// - "Instagram API with Instagram Login" (legacy): host graph.instagram.com,
//   token Instagram User (IGAA…) long-lived 60gg, rinnovabile via ig_refresh_token.
// Riconoscere il setup dal token permette di migrare (e tornare indietro)
// cambiando solo il secret IG_GRAPH_TOKEN.

type GraphSetup = "unified" | "instagram";

const HOSTS: Record<GraphSetup, { base: string; version: string }> = {
  unified: { base: "https://graph.facebook.com", version: "v26.0" },
  instagram: { base: "https://graph.instagram.com", version: "v21.0" },
};

export const TOKEN_LIFETIME_MS = 60 * 24 * 60 * 60 * 1000; // long-lived: 60gg
const REFRESH_THRESHOLD_MS = 10 * 24 * 60 * 60 * 1000; // rinnova se < 10gg alla scadenza
// Quante richieste insight per-post lanciare in parallelo (lotto): bilancia
// velocità e rate limit della Graph API. 10 resta molto sotto i limiti Meta
// (uno snapshot completo fa ~80 chiamate) e dimezza i giri di rete rispetto a 4.
const MEDIA_INSIGHTS_CONCURRENCY = 10;

// I token Instagram Login iniziano per "IG" (IGAA…); quelli Facebook/unified per "EAA".
export function tokenSetup(token: string): GraphSetup {
  return token.startsWith("IG") ? "instagram" : "unified";
}

const ENV_IG_USER_ID = Deno.env.get("IG_BUSINESS_ACCOUNT_ID") ?? "";

type Sql = ReturnType<typeof postgres>;

type TokenState = { token: string; expiresAt: Date | null };

export type AccountData = {
  followers_count: number;
  follows_count: number;
  media_count: number;
};

export type MediaInsight = {
  ig_media_id: string;
  media_type: string | null;
  permalink: string | null;
  caption: string | null;
  posted_at: string | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  reach: number | null;
  views: number | null;
  thumbnail_url: string | null;
  media_url: string | null;
  // Metriche extra (storie: replies, navigation, total_interactions, ...).
  insights: Record<string, number | null> | null;
};

// ── Token ────────────────────────────────────────────────────────────────────

// Legge il token "vivo" da instagram.app_config; al primo run fa il bootstrap dal
// secret IG_GRAPH_TOKEN e lo persiste con la sua scadenza.
export async function getAccessToken(sql: Sql): Promise<TokenState> {
  const rows = await sql<
    { access_token: string | null; token_expires_at: Date | null }[]
  >`select access_token, token_expires_at from instagram.app_config where id = 1`;

  if (rows[0]?.access_token) {
    return { token: rows[0].access_token, expiresAt: rows[0].token_expires_at };
  }

  const envToken = Deno.env.get("IG_GRAPH_TOKEN") ?? "";

  if (!envToken) throw new Error("IG token non configurato (IG_GRAPH_TOKEN)");

  const expiresAt = await tokenExpiry(envToken);

  await persistToken(sql, envToken, expiresAt);

  return { token: envToken, expiresAt };
}

// expiresAt = null → token senza scadenza (tipico del login unificato).
export async function persistToken(
  sql: Sql,
  token: string,
  expiresAt: Date | null,
) {
  await sql`
    insert into instagram.app_config (id, access_token, token_expires_at, updated_at)
    values (1, ${token}, ${expiresAt?.toISOString() ?? null}, now())
    on conflict (id) do update
      set access_token = excluded.access_token,
          token_expires_at = excluded.token_expires_at,
          updated_at = now()
  `;
}

// Scadenza di un token appena adottato. Instagram Login: long-lived 60gg.
// Login unificato: la chiede a debug_token (expires_at 0 = mai). Best-effort:
// se debug_token non risponde si assume "nessuna scadenza nota" (null); un token
// davvero scaduto emerge comunque come code 190 con alert email dal cron.
export async function tokenExpiry(token: string): Promise<Date | null> {
  if (tokenSetup(token) === "instagram") {
    return new Date(Date.now() + TOKEN_LIFETIME_MS);
  }

  try {
    const data = await graphGet("debug_token", { input_token: token }, token);
    const expiresAt = data?.data?.expires_at;

    return typeof expiresAt === "number" && expiresAt > 0
      ? new Date(expiresAt * 1000)
      : null;
  } catch {
    return null;
  }
}

// Rotazione: quando il token in DB è invalidato (code 190), si prova il secret
// IG_GRAPH_TOKEN se diverso da quello appena fallito. Così per ruotare il token
// basta aggiornare il secret su Supabase e premere "Aggiorna": il chiamante lo
// persiste in DB solo dopo una chiamata Graph andata a buon fine.
export function envTokenCandidate(failedToken: string): string | null {
  const envToken = Deno.env.get("IG_GRAPH_TOKEN") ?? "";

  return envToken && envToken !== failedToken ? envToken : null;
}

// Migrazione al login unificato: se il secret contiene un token unificato e in DB
// c'è ancora un token Instagram Login (ancora valido, quindi il fallback su 190
// non scatterebbe mai), il secret ha la precedenza. Il chiamante lo persiste solo
// dopo uno snapshot riuscito; se fallisce l'errore emerge invece di essere
// nascosto dal vecchio token.
export function envUpgradeCandidate(currentToken: string): string | null {
  const envToken = Deno.env.get("IG_GRAPH_TOKEN") ?? "";

  return envToken &&
    envToken !== currentToken &&
    tokenSetup(envToken) === "unified" &&
    tokenSetup(currentToken) === "instagram"
    ? envToken
    : null;
}

// Rinnova il token se prossimo alla scadenza e ripersiste. Ritorna il token valido.
// Solo Instagram Login: il token unificato non ha un refresh equivalente.
export async function refreshIfNeeded(
  sql: Sql,
  state: TokenState,
): Promise<string> {
  if (
    tokenSetup(state.token) !== "instagram" ||
    !state.expiresAt ||
    state.expiresAt.getTime() - Date.now() > REFRESH_THRESHOLD_MS
  ) {
    return state.token;
  }

  const url = `${HOSTS.instagram.base}/refresh_access_token?grant_type=ig_refresh_token&access_token=${state.token}`;
  const res = await fetch(url);

  if (!res.ok) {
    // Refresh fallito: non è fatale, continuiamo col token attuale finché vale.
    return state.token;
  }

  const json = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
  const expiresAt = new Date(Date.now() + json.expires_in * 1000);

  await persistToken(sql, json.access_token, expiresAt);

  return json.access_token;
}

// ── Account ID ───────────────────────────────────────────────────────────────

// ID dell'account professionale Instagram. Instagram Login: il secret
// IG_BUSINESS_ACCOUNT_ID. Login unificato: verificato contro gli account
// assegnati al token (/me/assigned_instagram_accounts; /me qui è il system user,
// non l'account IG). Se il secret è tra quelli assegnati vince lui, altrimenti si
// usa l'unico account assegnato. Cache per token: una sola chiamata per run.
const accountIdCache = new Map<string, Promise<string>>();

function igUserId(token: string): Promise<string> {
  let id = accountIdCache.get(token);

  if (!id) {
    id = resolveIgUserId(token);
    accountIdCache.set(token, id);
  }

  return id;
}

async function resolveIgUserId(token: string): Promise<string> {
  if (tokenSetup(token) === "instagram") return ENV_IG_USER_ID;

  let assigned: string[] = [];

  try {
    const data = await graphGet(
      "me/assigned_instagram_accounts",
      { fields: "id,username" },
      token,
    );

    assigned = (data.data ?? [])
      .map((a: { id?: string }) => a.id)
      .filter((id: unknown): id is string => typeof id === "string");
  } catch {
    // es. token di test generato dal dashboard: si ripiega sul secret
  }

  if (
    ENV_IG_USER_ID &&
    (!assigned.length || assigned.includes(ENV_IG_USER_ID))
  ) {
    return ENV_IG_USER_ID;
  }
  if (assigned.length === 1) return assigned[0];
  if (assigned.length > 1) {
    throw new Error(
      `Più account Instagram assegnati al token (${assigned.join(", ")}): imposta IG_BUSINESS_ACCOUNT_ID`,
    );
  }

  throw new Error(
    "Account Instagram non trovato: imposta IG_BUSINESS_ACCOUNT_ID",
  );
}

// ── Errors ───────────────────────────────────────────────────────────────────

// Errore Graph strutturato: conserva status HTTP e `error.code` di Meta, così i
// chiamanti distinguono un token invalido (190) dagli altri guasti.
export class GraphApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | null,
    body: string,
  ) {
    super(`Graph API ${status}: ${body}`);
    this.name = "GraphApiError";
  }
}

// 190 = token scaduto, revocato o invalidato (cambio password, controllo di
// sicurezza Meta). Nessun refresh lo recupera: serve un token nuovo.
export function isTokenInvalid(e: unknown): boolean {
  return e instanceof GraphApiError && e.code === 190;
}

export const IG_TOKEN_INVALID_MESSAGE =
  "Token Instagram non più valido (Meta l'ha invalidato, es. dopo un cambio password). " +
  "Generane uno nuovo dal Meta App Dashboard, aggiorna il secret IG_GRAPH_TOKEN su Supabase e riprova.";

// ── Graph calls ───────────────────────────────────────────────────────────────

async function graphGet(
  path: string,
  params: Record<string, string>,
  token: string,
): Promise<any> {
  const qs = new URLSearchParams({ ...params, access_token: token });

  const { base, version } = HOSTS[tokenSetup(token)];

  return graphGetUrl(`${base}/${version}/${path}?${qs}`);
}

// Fetch di una URL Graph assoluta — usato per seguire i cursori di paginazione
// (`paging.next`), che Meta ritorna già completi di access_token e cursore.
async function graphGetUrl(url: string): Promise<any> {
  const res = await fetch(url);

  if (!res.ok) {
    const body = await res.text();
    let code: number | null = null;

    try {
      code = JSON.parse(body)?.error?.code ?? null;
    } catch {
      // body non JSON: resta code = null
    }

    throw new GraphApiError(res.status, code, body);
  }

  return res.json();
}

export async function fetchAccount(token: string): Promise<AccountData> {
  const data = await graphGet(
    await igUserId(token),
    { fields: "followers_count,follows_count,media_count" },
    token,
  );

  return {
    followers_count: data.followers_count ?? 0,
    follows_count: data.follows_count ?? 0,
    media_count: data.media_count ?? 0,
  };
}

// Metriche engagement account-level richieste con metric_type=total_value.
// Raggruppate in piccoli batch: la Graph API risponde 400 sull'intera richiesta
// se anche una sola metrica è invalida/deprecata, quindi un gruppo che fallisce
// non deve azzerare gli altri. Diverse di queste sono storicamente Business-only
// o rinominate tra versioni Graph e possono mancare sull'API Instagram Login.
const ACCOUNT_ENGAGEMENT_GROUPS: string[][] = [
  ["total_interactions", "likes", "comments", "saves", "shares", "replies"],
  ["accounts_engaged", "profile_views", "profile_links_taps"],
  ["follows_and_unfollows", "views"],
];

// Insight account best-effort. Mai fatale: ogni blocco degrada in silenzio se il
// metric non è disponibile (es. account < 100 follower o metric deprecato).
// Ritorna { reach?, reach28?, engagement? } — chiavi assenti = metrica mancante.
// I blocchi sono indipendenti: partono tutti in parallelo.
export async function fetchAccountInsights(
  token: string,
): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  const userId = await igUserId(token);
  const engagement: Record<string, number> = {};

  await Promise.all([
    // Reach giornaliero (serie storica: forma values[0].value).
    (async () => {
      try {
        const data = await graphGet(
          `${userId}/insights`,
          { metric: "reach", period: "day" },
          token,
        );

        out.reach = data.data?.[0]?.values?.[0]?.value ?? null;
      } catch {
        // ignorato di proposito
      }
    })(),

    // Reach rolling a 28 giorni.
    (async () => {
      try {
        const data = await graphGet(
          `${userId}/insights`,
          { metric: "reach", period: "days_28" },
          token,
        );

        out.reach28 = data.data?.[0]?.values?.[0]?.value ?? null;
      } catch {
        // ignorato di proposito
      }
    })(),

    // Engagement account-level (forma total_value: entry.total_value.value).
    ...ACCOUNT_ENGAGEMENT_GROUPS.map(async (group) => {
      try {
        const data = await graphGet(
          `${userId}/insights`,
          {
            metric: group.join(","),
            metric_type: "total_value",
            period: "day",
          },
          token,
        );

        for (const entry of data.data ?? []) {
          const value = entry?.total_value?.value;

          if (entry?.name && typeof value === "number") {
            engagement[entry.name] = value;
          }
        }
      } catch {
        // gruppo non disponibile: si perde solo questo batch, non gli altri
      }
    }),

    // Follower online per ora (UTC), audience-based: complementa il "quando
    // pubblicare" che è basato solo sui post. Meta ritorna ~30 valori giornalieri
    // (mappa ora→conteggio): ne faccio la media per ora. Best-effort.
    (async () => {
      try {
        const data = await graphGet(
          `${userId}/insights`,
          { metric: "online_followers", period: "lifetime" },
          token,
        );
        const sums: Record<string, number> = {};
        let days = 0;

        for (const v of data.data?.[0]?.values ?? []) {
          const map = v?.value;

          if (map && typeof map === "object" && Object.keys(map).length) {
            days++;
            for (const [hour, count] of Object.entries(map)) {
              if (typeof count === "number") {
                sums[hour] = (sums[hour] ?? 0) + count;
              }
            }
          }
        }

        if (days > 0) {
          const avg: Record<string, number> = {};

          for (const [hour, total] of Object.entries(sums)) {
            avg[hour] = Math.round(total / days);
          }
          out.onlineFollowers = avg;
        }
      } catch {
        // best-effort: metric non disponibile o permesso mancante
      }
    })(),
  ]);

  if (Object.keys(engagement).length) out.engagement = engagement;

  return out;
}

// Demografica dei follower (età, genere, paese, città). Best-effort: richiede
// il permesso instagram_manage_insights (unified) / instagram_business_manage_insights (Instagram Login) e ≥100 follower. Se non
// disponibile ritorna {} senza rompere lo snapshot.
export async function fetchFollowerDemographics(
  token: string,
): Promise<Record<string, Record<string, number>>> {
  const out: Record<string, Record<string, number>> = {};
  const userId = await igUserId(token);

  // Le 4 dimensioni sono richieste indipendenti: in parallelo.
  await Promise.all(
    ["age", "gender", "country", "city"].map(async (dim) => {
      try {
        const data = await graphGet(
          `${userId}/insights`,
          {
            metric: "follower_demographics",
            period: "lifetime",
            timeframe: "last_30_days",
            breakdown: dim,
            metric_type: "total_value",
          },
          token,
        );

        const results =
          data.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
        const map: Record<string, number> = {};

        for (const r of results) {
          const key = r.dimension_values?.[0];

          if (key != null) map[String(key)] = r.value ?? 0;
        }

        if (Object.keys(map).length) out[dim] = map;
      } catch {
        // best-effort: metric non disponibile o permesso mancante
      }
    }),
  );

  return out;
}

// Media recenti + insight per-post. like/comment vengono dai campi diretti
// (più affidabili); reach/saves/shares/views dagli insights (best-effort).
// Recupera TUTTI i post seguendo la paginazione (`paging.next`), non solo gli
// ultimi N. `pageSize` è la dimensione della pagina Graph; `maxPages` è un tetto
// di sicurezza contro loop infiniti (200 pagine × 100 = 20k post, ben oltre il reale).
export async function fetchRecentMedia(
  token: string,
  pageSize = 100,
  maxPages = 200,
): Promise<MediaInsight[]> {
  const fields =
    "id,media_type,media_product_type,permalink,caption,timestamp,like_count,comments_count,media_url,thumbnail_url";

  const items: any[] = [];

  let page = await graphGet(
    `${await igUserId(token)}/media`,
    { fields, limit: String(pageSize) },
    token,
  );
  let pages = 0;

  while (true) {
    items.push(...(page.data ?? []));

    const next = page.paging?.next as string | undefined;

    if (!next || ++pages >= maxPages) break;
    page = await graphGetUrl(next);
  }

  // Gli insight si recuperano a lotti paralleli (CONCURRENCY per volta) anziché
  // uno alla volta: il collo di bottiglia è l'attesa di rete, non la CPU.
  // Lotti contenuti per non sfondare i rate limit della Graph API.
  const media: MediaInsight[] = [];

  for (let i = 0; i < items.length; i += MEDIA_INSIGHTS_CONCURRENCY) {
    const batch = items.slice(i, i + MEDIA_INSIGHTS_CONCURRENCY);
    const insightsBatch = await Promise.all(
      batch.map((m) => fetchMediaInsights(m.id, token)),
    );

    batch.forEach((m, j) => {
      const insights = insightsBatch[j];

      media.push({
        ig_media_id: m.id,
        media_type:
          m.media_product_type === "REELS" ? "REEL" : (m.media_type ?? null),
        permalink: m.permalink ?? null,
        caption: m.caption ?? null,
        posted_at: m.timestamp ?? null,
        likes: m.like_count ?? null,
        comments: m.comments_count ?? null,
        saves: insights.saved,
        shares: insights.shares,
        reach: insights.reach,
        views: insights.views,
        // thumbnail_url presente per video/reel; per le immagini usiamo media_url.
        thumbnail_url: m.thumbnail_url ?? null,
        media_url: m.media_url ?? null,
        insights: null,
      });
    });
  }

  return media;
}

// Storie attualmente attive (la Graph API le espone solo finché sono vive, 24h).
// Best-effort: se l'endpoint o gli insight non sono disponibili, ritorna [].
// Le metriche storia (reach/replies/navigation/...) finiscono in `insights`.
export async function fetchStories(token: string): Promise<MediaInsight[]> {
  let list: any;

  try {
    list = await graphGet(
      `${await igUserId(token)}/stories`,
      {
        fields:
          "id,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url",
      },
      token,
    );
  } catch {
    return [];
  }

  // Poche storie vive alla volta (24h): gli insight partono tutti in parallelo.
  const items: {
    id: string;
    permalink?: string;
    timestamp?: string;
    thumbnail_url?: string;
    media_url?: string;
  }[] = list.data ?? [];
  const insightsAll = await Promise.all(
    items.map((s) => fetchStoryInsights(s.id, token)),
  );
  const stories: MediaInsight[] = [];

  items.forEach((s, i) => {
    const insights = insightsAll[i];

    stories.push({
      ig_media_id: s.id,
      media_type: "STORY",
      permalink: s.permalink ?? null,
      caption: null,
      posted_at: s.timestamp ?? null,
      likes: null,
      comments: null,
      saves: null,
      shares: typeof insights.shares === "number" ? insights.shares : null,
      reach: typeof insights.reach === "number" ? insights.reach : null,
      views: typeof insights.views === "number" ? insights.views : null,
      thumbnail_url: s.thumbnail_url ?? null,
      media_url: s.media_url ?? null,
      insights,
    });
  });

  return stories;
}

async function fetchStoryInsights(
  mediaId: string,
  token: string,
): Promise<Record<string, number | null>> {
  try {
    const data = await graphGet(
      `${mediaId}/insights`,
      { metric: "reach,replies,shares,total_interactions,navigation" },
      token,
    );
    const map: Record<string, number | null> = {};

    for (const entry of data.data ?? []) {
      map[entry.name] = entry.values?.[0]?.value ?? null;
    }

    return map;
  } catch {
    return {};
  }
}

async function fetchMediaInsights(
  mediaId: string,
  token: string,
): Promise<Record<string, number | null>> {
  try {
    const data = await graphGet(
      `${mediaId}/insights`,
      { metric: "reach,saved,shares,views" },
      token,
    );
    const map: Record<string, number | null> = {};

    for (const entry of data.data ?? []) {
      map[entry.name] = entry.values?.[0]?.value ?? null;
    }

    return map;
  } catch {
    return {};
  }
}

// ── Normalizzazione username ─────────────────────────────────────────────────
// L'export Instagram non è uniforme: lo username può arrivare da `value`, da
// `title` o ricavato dall'href, con case e decorazioni diverse tra il file
// follower e quello dei seguiti. Le tabelle hanno la chiave sullo username, quindi
// senza una forma canonica la stessa persona compare due volte e resta per sempre
// nella lista "non ti ricambia". Forma canonica = minuscolo, senza @ né slash.
// Stessa normalizzazione applicata dal parser degli export (instagramExportParse.ts).
export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== "string") return "";

  return raw
    .trim()
    .replace(/^@+/, "")
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
}

// Soglia di completezza dell'export follower: sotto questa frazione del conteggio
// reale dell'account il file è troncato (export richiesto con periodo ristretto) e
// il diff produrrebbe centinaia di falsi unfollow.
export const EXPORT_RELIABLE_RATIO = 0.85;

export function isExportReliable(
  exportedCount: number,
  accountFollowers: number | null | undefined,
): boolean {
  if (!accountFollowers || accountFollowers <= 0) return true;

  return exportedCount >= accountFollowers * EXPORT_RELIABLE_RATIO;
}
