-- Account "non disponibili" (disattivati o eliminati): non devono contare come
-- unfollow. L'export non lo dice esplicitamente, quindi due segnali:
--
--  1. automatico (`vanished`): era nei tuoi seguiti nell'export precedente e in
--     quello in cui è sparito dai follower è sparito ANCHE dai seguiti. Un account
--     disattivato sparisce da entrambe le liste; un unfollow vero no (lo segui
--     ancora finché non lo togli tu).
--  2. manuale (`instagram.unavailable_accounts`): per chi non seguivi, l'unico
--     modo di saperlo è aprire il profilo ("Pagina non disponibile") e segnarlo.

create table if not exists instagram.unavailable_accounts (
  username   text primary key check (username = lower(username)),
  marked_at  timestamptz not null default now()
);
alter table instagram.unavailable_accounts enable row level security;

-- Unfollow con la classificazione: usata da admin-instagram-stats (conteggi,
-- serie giornaliera, lista) e da admin-instagram-export (email riepilogo).
create or replace view instagram.unfollow_events_classified
with (security_invoker = true) as
select
  e.id,
  e.username,
  e.detected_at,
  e.gone_between,
  e.was_following_since,
  coalesce(
    cur.following_snapshot_id is not null
    and prev.following_snapshot_id is not null
    and cur.following_snapshot_id <> prev.following_snapshot_id
    and exists (
      select 1 from instagram.following f
      where f.snapshot_id = prev.following_snapshot_id
        and f.username = e.username
    )
    and not exists (
      select 1 from instagram.following f
      where f.snapshot_id = cur.following_snapshot_id
        and f.username = e.username
    ),
    false
  ) as vanished,
  exists (
    select 1 from instagram.unavailable_accounts u
    where u.username = e.username
  ) as marked_unavailable
from instagram.unfollow_events e
left join instagram.follower_snapshots cur on cur.id = e.gone_between
left join lateral (
  select p.following_snapshot_id
  from instagram.follower_snapshots p
  where p.captured_at < cur.captured_at
  order by p.captured_at desc
  limit 1
) prev on true;
