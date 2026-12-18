-- ====================== PUSH NOTIFICATIONS (iOS APP) ====================== --
-- Dispositivi registrati dall'app iOS (Capacitor) e storico dei broadcast push.
--
-- GDPR: si salva SOLO il token APNs, senza email, nomi o altri identificativi.
-- Il token identifica l'installazione dell'app, non la persona, e viene
-- cancellato quando l'utente disattiva le notifiche nell'app o quando Apple lo
-- segnala come non più valido (410 / BadDeviceToken) durante un invio.
--
-- Accesso: solo dalle Edge Functions (service_role / connessione diretta), come
-- per `subscribers`. RLS attiva, nessuna policy e nessun GRANT ai ruoli del
-- Data API: il client non legge né scrive direttamente queste tabelle.

-- ====== push_devices ====== --
create table if not exists public.push_devices (
  token text primary key check (char_length(token) between 32 and 200),
  platform text not null default 'ios' check (platform in ('ios')),
  -- 'sandbox' per le build di sviluppo da Xcode, 'production' per TestFlight/App Store:
  -- APNs usa host diversi e un token sandbox fallisce sull'host di produzione.
  environment text not null default 'production'
    check (environment in ('sandbox', 'production')),
  -- Categorie scelte dall'utente nelle impostazioni dell'app. Un broadcast di una
  -- categoria arriva solo ai dispositivi che la contengono.
  topics text[] not null default array['release', 'live', 'presave', 'video', 'news']
    check (topics <@ array['release', 'live', 'presave', 'video', 'news']),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.push_devices enable row level security;
revoke all on table public.push_devices from anon, authenticated;

-- ====== push_broadcasts ====== --
create table if not exists public.push_broadcasts (
  id uuid primary key default gen_random_uuid(),
  topic text not null
    check (topic in ('release', 'live', 'presave', 'video', 'news')),
  title text not null check (char_length(title) between 1 and 100),
  body text not null check (char_length(body) between 1 and 400),
  -- Percorso interno dell'app aperto al tap (es. "/live/into-the-laccoverse").
  url text check (url is null or url ~ '^/[A-Za-z0-9/_-]*$'),
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  removed_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.push_broadcasts enable row level security;
revoke all on table public.push_broadcasts from anon, authenticated;

create index if not exists push_devices_topics_idx
  on public.push_devices using gin (topics);
