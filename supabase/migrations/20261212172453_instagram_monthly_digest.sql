-- Riepilogo email mensile degli unfollower (il 1° del mese, 08:30 UTC). La
-- notifica giornaliera passa al bot Telegram; l'email resta come riepilogo.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'ig-monthly-digest') then
    perform cron.unschedule('ig-monthly-digest');
  end if;
end $$;

select cron.schedule(
  'ig-monthly-digest',
  '30 8 1 * *',
  $$
  select net.http_post(
    url     := 'https://hnjsfwhtnntjzpwzxgut.supabase.co/functions/v1/admin-instagram-drive-import?task=monthly',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ig_cron_secret')
    ),
    body    := '{}'::jsonb
  );
  $$
);
