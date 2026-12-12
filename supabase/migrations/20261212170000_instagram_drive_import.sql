-- Import automatico degli export Instagram da Google Drive.
--   1. instagram.drive_imports: registro degli export Drive già elaborati, così
--      ogni cartella `meta-…` si importa una sola volta.
--   2. instagram.app_config.drive_export_expires_on: scadenza dell'esportazione
--      programmata su Meta (giornaliera per 3 anni, creata il 2026-12-12), per il
--      promemoria di rinnovo. Al rinnovo va aggiornata a mano.
--   3. pg_cron: import ogni 2 ore, controlli (rinnovo, export mancanti) ogni
--      mattina. Il promemoria settimanale "carica l'export" non serve più.
-- Auth dei job: header x-cron-secret dal Vault (`ig_cron_secret`), come per lo
-- snapshot giornaliero.

create table instagram.drive_imports (
  drive_id     text primary key,
  name         text not null,
  exported_at  timestamptz not null,
  imported_at  timestamptz not null default now(),
  status       text not null check (status in ('imported', 'empty', 'older')),
  snapshot_id  bigint references instagram.follower_snapshots (id) on delete set null,
  unfollowers  int
);
alter table instagram.drive_imports enable row level security;
revoke all on instagram.drive_imports from anon, authenticated;

alter table instagram.app_config
  add column drive_export_expires_on date;

insert into instagram.app_config (id, drive_export_expires_on)
values (1, date '2029-12-12')
on conflict (id) do update
  set drive_export_expires_on = excluded.drive_export_expires_on;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'ig-export-reminder-weekly') then
    perform cron.unschedule('ig-export-reminder-weekly');
  end if;
  if exists (select 1 from cron.job where jobname = 'ig-drive-import') then
    perform cron.unschedule('ig-drive-import');
  end if;
  if exists (select 1 from cron.job where jobname = 'ig-drive-checks-daily') then
    perform cron.unschedule('ig-drive-checks-daily');
  end if;
end $$;

-- Import ogni 2 ore: Meta non garantisce l'orario di consegna.
select cron.schedule(
  'ig-drive-import',
  '20 */2 * * *',
  $$
  select net.http_post(
    url     := 'https://hnjsfwhtnntjzpwzxgut.supabase.co/functions/v1/admin-instagram-drive-import',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ig_cron_secret')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Controlli giornalieri (08:00 UTC): promemoria di rinnovo e export mancanti.
select cron.schedule(
  'ig-drive-checks-daily',
  '0 8 * * *',
  $$
  select net.http_post(
    url     := 'https://hnjsfwhtnntjzpwzxgut.supabase.co/functions/v1/admin-instagram-drive-import?task=checks',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ig_cron_secret')
    ),
    body    := '{}'::jsonb
  );
  $$
);
