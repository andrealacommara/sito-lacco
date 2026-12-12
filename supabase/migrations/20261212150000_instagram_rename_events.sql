-- Cambi di nome scambiati per unfollow + nuovo follow.
-- L'export Instagram ha solo lo username: chi si rinomina sparisce dal vecchio
-- nome (→ unfollow_events) e ricompare col nuovo (→ follow_events). La coppia si
-- riconosce dalla data di inizio follow, identica al secondo: il vecchio nome è
-- sparito nello snapshot S e nello stesso S compare un nome nuovo (assente nello
-- snapshot precedente) con lo stesso followed_you_at. Da questa revisione
-- admin-instagram-export non genera più queste coppie; qui si ripulisce lo storico.
--
-- DISTRUTTIVO. Conteggio prima di lanciare:
-- select count(*) from instagram.unfollow_events e
-- join instagram.followers cur
--   on cur.snapshot_id = e.gone_between
--  and cur.followed_you_at = e.was_following_since
--  and cur.username <> e.username
-- join instagram.follow_events g
--   on g.gained_between = e.gone_between and g.username = cur.username;

with rename_pairs as (
  select e.id as unfollow_id, g.id as follow_id
  from instagram.unfollow_events e
  join instagram.followers cur
    on cur.snapshot_id = e.gone_between
   and cur.followed_you_at = e.was_following_since
   and cur.username <> e.username
  join instagram.follow_events g
    on g.gained_between = e.gone_between
   and g.username = cur.username
  where e.was_following_since is not null
),
deleted_unfollows as (
  delete from instagram.unfollow_events e
  using rename_pairs r
  where r.unfollow_id = e.id
)
delete from instagram.follow_events g
using rename_pairs r
where r.follow_id = g.id;
