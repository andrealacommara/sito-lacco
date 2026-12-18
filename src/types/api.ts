// Contratto FE ↔ BE per le Edge Functions Supabase
// Endpoint base: import.meta.env.VITE_SUPABASE_URL + '/functions/v1/'

// POST /functions/v1/subscribe
export type SubscribeBody = {
  email: string;
  firstName?: string;
  releaseSlug?: string;
  source: "presave_form" | "newsletter_form";
  consent: true;
  _hp?: string; // honeypot (deve essere vuoto)
};
export type SubscribeResponse = {
  ok: boolean;
  message: string;
};

// GET /functions/v1/unsubscribe?token=xxx
export type UnsubscribeResponse = {
  ok: boolean;
  error?: string;
};

// GET /functions/v1/admin-subscribers (richiede Bearer JWT)
export type AdminSubscriber = {
  id: string;
  email: string;
  firstName?: string;
  status: "confirmed" | "unsubscribed" | "bounced";
  source: "presave_form" | "newsletter_form" | "manual";
  releaseSlug?: string;
  consentTimestamp?: string;
  createdAt: string;
};
export type AdminSubscribersResponse = {
  subscribers: AdminSubscriber[];
  total: number;
};

// POST /functions/v1/admin-subscribers (aggiunta manuale, richiede Bearer JWT)
export type AdminAddSubscriberBody = {
  email: string;
  firstName?: string;
  consentTimestamp: string; // ISO date del consenso raccolto di persona
  note?: string;
};

// PATCH /functions/v1/admin-subscribers (disiscrizione manuale, richiede Bearer JWT)
export type AdminUnsubscribeBody = {
  ids: string[];
};
export type AdminUnsubscribeResponse = {
  ok: boolean;
  updated?: number;
  error?: string;
};

// POST /functions/v1/admin-broadcast (richiede Bearer JWT)
// Il FE renderizza l'HTML via announcementEmailHtml() e lo passa come htmlBody.
// Se recipientIds è presente, invia solo a quei subscriber (invio singolo) invece
// che all'intera audience Resend.
export type BroadcastBody = {
  subject: string;
  htmlBody: string;
  dry?: boolean; // se true, restituisce solo recipientCount senza inviare
  recipientIds?: string[];
};
export type BroadcastResponse = {
  ok: boolean;
  broadcastId?: string;
  recipientCount?: number;
  sent?: number;
  failed?: number;
  dry?: boolean;
  syncUpdated?: number; // quanti subscriber sono stati riallineati con Resend prima dell'invio "a tutti"
  error?: string;
};

// POST /functions/v1/admin-sync-resend (richiede Bearer JWT)
export type AdminSyncResendResponse = {
  ok: boolean;
  checked?: number;
  updated?: number;
  error?: string;
};

// POST /functions/v1/send-magic-link
export type SendMagicLinkBody = {
  redirectTo?: string;
};
export type SendMagicLinkResponse = {
  ok: boolean;
  message?: string;
};

// GET /functions/v1/admin-stats (richiede Bearer JWT)
export type AdminStatsResponse = {
  ok: boolean;
  confirmed?: number;
  unsubscribed?: number;
  bounced?: number;
  newLast7Days?: number;
  error?: string;
};

// ── Instagram analytics (tutti richiedono Bearer JWT) ────────────────────────

export type InstagramGrowthPoint = {
  date: string; // YYYY-MM-DD
  followers: number;
  follows: number;
  reach?: number | null; // reach account giornaliero (best-effort, può mancare)
};

export type InstagramPost = {
  id: string;
  permalink: string | null;
  caption: string | null;
  mediaType: string | null; // IMAGE | VIDEO | CAROUSEL_ALBUM | REEL | STORY
  postedAt: string | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  reach: number | null;
  views: number | null;
  thumbnailUrl: string | null;
  mediaUrl: string | null;
  // Metriche extra delle storie (reach/replies/navigation/...).
  storyMetrics?: Record<string, number | null> | null;
  engagement: number;
};

export type InstagramRecentUnfollower = {
  username: string;
  since: string | null; // was_following_since
  detectedAt: string;
  // Lo segui ancora (ultima lista "seguiti"); null se non hai mai caricato i seguiti.
  stillFollowing?: boolean | null;
  // Sparito nello stesso export sia dai follower sia dai seguiti: account
  // disattivato o eliminato, non conta come unfollow.
  vanished?: boolean;
};

// Crescita scomposta: follower guadagnati/persi per giorno.
export type InstagramFlowPoint = {
  date: string; // YYYY-MM-DD
  gained: number;
  lost: number;
};

// Serie storica engagement di un post (accumulo nei giorni dopo la pubblicazione).
export type InstagramVelocity = {
  id: string;
  series: {
    capturedAt: string; // YYYY-MM-DD
    likes: number;
    comments: number;
    saves: number;
  }[];
};

// Diff tra gli ultimi due snapshot dei "seguiti".
export type InstagramFollowingChanges = {
  stoppedFollowing: string[];
  startedFollowing: string[];
};

// Relazioni dall'ultimo export: le tre liste vengono dallo snapshot follower e dal
// following snapshot ACCOPPIATO (stesso upload). available = false finché non c'è
// un export che includa anche la lista "Seguiti".
export type InstagramRelationships = {
  available: boolean;
  reliable: boolean; // false se l'export follower era incompleto (periodo ristretto)
  capturedAt: string | null; // quando è stato caricato l'export: le liste sono ferme lì
  followingCapturedAt: string | null;
  mutuals: string[]; // vi seguite a vicenda
  notFollowingBack: string[]; // li segui ma non ti seguono
  fans: string[]; // ti seguono ma non li segui
  overrides: string[]; // corretti a mano con "ora mi segue", in attesa del prossimo export
};

// Tag manuale assegnato a un account nella lista "Non ti ricambiano".
export type InstagramAccountTag = "persona" | "vip" | "pagina";

// Demografica follower da Instagram (chiave dimensione → valore → conteggio).
// Es: { age: { "25-34": 45 }, gender: { F: 60, M: 40 }, country: { IT: 80 } }.
export type InstagramDemographics = {
  age?: Record<string, number>;
  gender?: Record<string, number>;
  country?: Record<string, number>;
  city?: Record<string, number>;
};

// Engagement a livello account da Meta (metric_type=total_value). Tutti i campi
// sono best-effort: assenti/null se la metrica non è disponibile sull'account.
export type InstagramAccountEngagement = {
  totalInteractions?: number | null; // like + commenti + salvataggi + condivisioni
  accountsEngaged?: number | null; // account unici che hanno interagito
  profileViews?: number | null;
  profileLinksTaps?: number | null; // tap sui link in bio
  followsAndUnfollows?: number | null;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  saves?: number | null;
  shares?: number | null;
  replies?: number | null;
};

// GET /functions/v1/admin-instagram-stats
export type InstagramStatsResponse = {
  ok: boolean;
  followers?: number | null;
  follows?: number | null;
  mediaCount?: number | null;
  delta7d?: number | null;
  unfollowersLast30?: number;
  growth?: InstagramGrowthPoint[];
  posts?: InstagramPost[];
  flow?: InstagramFlowPoint[];
  velocity?: InstagramVelocity[];
  followingChanges?: InstagramFollowingChanges;
  relationships?: InstagramRelationships;
  markedUnfollowed?: string[];
  // Tag manuali per account: username → tag (persona | vip | pagina).
  tags?: Record<string, InstagramAccountTag>;
  demographics?: InstagramDemographics | null;
  // Engagement account-level da Meta (best-effort, popolato solo in avanti).
  accountEngagement?: InstagramAccountEngagement | null;
  reach28?: number | null; // reach account rolling a 28 giorni
  // Follower online per ora UTC (0-23 → conteggio medio). Best-effort.
  onlineFollowers?: Record<string, number> | null;
  recentUnfollowers?: InstagramRecentUnfollower[];
  // Segnati a mano come "non disponibile" (pagina non disponibile su Instagram).
  unavailableAccounts?: string[];
  tokenExpiresAt?: string | null;
  error?: string;
};

// POST /functions/v1/admin-instagram-snapshot (trigger manuale dall'admin)
export type InstagramSnapshotResponse = {
  ok: boolean;
  followers?: number;
  mediaTracked?: number;
  // "ig_token_invalid": il token Graph va rigenerato (Meta code 190).
  code?: string;
  error?: string;
};

// ========================== PUSH NOTIFICATIONS (APP iOS) ========================== //
export type PushTopicKey = "release" | "live" | "presave" | "video" | "news";

export type PushBroadcastItem = {
  id: string;
  topic: PushTopicKey;
  title: string;
  body: string;
  url: string | null;
  sent: number;
  failed: number;
  removed: number;
  createdAt: string;
};

// GET /functions/v1/admin-push
export type AdminPushStatsResponse = {
  ok: boolean;
  // false finché i secrets APNS_* non sono impostati su Supabase
  configured?: boolean;
  devices?: {
    total: number;
    sandbox: number;
    byTopic: Record<PushTopicKey, number>;
  };
  history?: PushBroadcastItem[];
  error?: string;
};

// POST /functions/v1/admin-push
export type AdminPushSendResponse = {
  ok: boolean;
  test?: boolean;
  targeted?: number;
  sent?: number;
  failed?: number;
  removed?: number;
  errors?: string[];
  error?: string;
};
