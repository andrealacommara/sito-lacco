import type postgres from "https://esm.sh/postgres@3.4.5";

import { sendInstagramDigest } from "./email.ts";
import { isExportReliable, normalizeUsername } from "./instagram.ts";

// Import di un export follower/seguiti GIÀ parsato: crea un nuovo
// follower_snapshot accoppiato al relativo following_snapshot, fa il diff col
// precedente, scrive unfollow/follow events e notifica gli unfollower via email.
// Unica implementazione, condivisa dal caricamento manuale in /admin
// (admin-instagram-export) e dall'import automatico da Google Drive
// (admin-instagram-drive-import).
//
// Se l'export è troncato (molti meno nomi dei follower reali, tipico di un export
// richiesto con periodo ristretto) lo snapshot viene salvato ma il diff NON viene
// scritto: altrimenti centinaia di falsi unfollow finirebbero per sempre in churn,
// fedeltà e grafici.

type Sql = ReturnType<typeof postgres>;

export type ExportFollower = { username: string; followedYouAt: string | null };

export type ImportResult = {
  snapshotId: number;
  isFirstSnapshot: boolean;
  total: number;
  gained: number;
  partial: boolean;
  expected: number | null;
  got: number;
  unfollowers: { username: string; since: string | null }[];
};

const CHUNK = 1000;

// Forma canonica lato server: il client normalizza già, ma la chiave delle
// tabelle è lo username e un solo record fuori forma rompe il diff per sempre.
export function normalizeExport(
  rawFollowers: ExportFollower[] | undefined,
  rawFollowing: { username: string }[] | string[] | undefined,
): { followers: ExportFollower[]; following: string[] } {
  const followers = (rawFollowers ?? [])
    .map((f) => ({
      username: normalizeUsername(f?.username),
      followedYouAt: f?.followedYouAt ?? null,
    }))
    .filter((f) => f.username);
  const following = [
    ...new Set(
      (rawFollowing ?? [])
        .map((f) => normalizeUsername(typeof f === "string" ? f : f?.username))
        .filter((u) => !!u),
    ),
  ];

  return { followers, following };
}

export async function importExport(
  sql: Sql,
  followers: ExportFollower[],
  following: string[],
): Promise<ImportResult> {
  // Dedup per username (l'export può avere duplicati); vince chi ha la data.
  const seen = new Map<string, ExportFollower>();

  for (const f of followers) {
    const prevEntry = seen.get(f.username);

    if (!prevEntry || (!prevEntry.followedYouAt && f.followedYouAt)) {
      seen.set(f.username, f);
    }
  }
  const unique = [...seen.values()];

  // Completezza dell'export, valutata PRIMA di scrivere qualsiasi evento e
  // congelata sullo snapshot: a read-time non va più confrontata con un
  // conteggio live, che crescendo invaliderebbe da solo la fotografia.
  const account = await sql<{ followers_count: number }[]>`
    select followers_count from instagram.account_snapshots
    order by captured_at desc limit 1
  `;
  const accountFollowers = account[0]?.followers_count ?? null;
  const reliable = isExportReliable(unique.length, accountFollowers);

  const prev = await sql<{ id: number }[]>`
    select id from instagram.follower_snapshots
    order by captured_at desc limit 1
  `;
  const prevId = prev[0]?.id ?? null;

  // Lista "seguiti" (following): snapshot a parte, accoppiato a quello follower
  // così il confronto non-mutuals non mescola mai fotografie di date diverse.
  // Se l'export non porta i seguiti, riporto l'ultimo snapshot esistente.
  let followingSnapshotId: number | null = null;

  if (following.length > 0) {
    const fsnap = await sql<{ id: number }[]>`
      insert into instagram.following_snapshots (total_count)
      values (${following.length})
      returning id
    `;

    followingSnapshotId = fsnap[0].id;

    for (let i = 0; i < following.length; i += CHUNK) {
      const rows = following
        .slice(i, i + CHUNK)
        .map((username) => ({ snapshot_id: followingSnapshotId, username }));

      await sql`
        insert into instagram.following ${sql(rows, "snapshot_id", "username")}
        on conflict (snapshot_id, username) do nothing
      `;
    }
  } else {
    const lastFollowing = await sql<{ id: number }[]>`
      select id from instagram.following_snapshots
      order by captured_at desc limit 1
    `;

    followingSnapshotId = lastFollowing[0]?.id ?? null;
  }

  const created = await sql<{ id: number }[]>`
    insert into instagram.follower_snapshots
      (source, total_count, reliable, following_snapshot_id)
    values ('export', ${unique.length}, ${reliable}, ${followingSnapshotId})
    returning id
  `;
  const newId = created[0].id;

  for (let i = 0; i < unique.length; i += CHUNK) {
    const rows = unique.slice(i, i + CHUNK).map((f) => ({
      snapshot_id: newId,
      username: f.username,
      followed_you_at: f.followedYouAt,
    }));

    await sql`
      insert into instagram.followers ${sql(
        rows,
        "snapshot_id",
        "username",
        "followed_you_at",
      )}
      on conflict (snapshot_id, username) do nothing
    `;
  }

  let lost: { username: string; was_following_since: string | null }[] = [];
  let gained = 0;

  // Diff solo su export completi: da uno troncato uscirebbero centinaia di
  // falsi unfollow, permanenti e impossibili da distinguere a posteriori.
  //
  // Cambi di nome: l'export ha solo lo username, quindi chi si rinomina
  // sparirebbe come unfollow e ricomparirebbe come nuovo follower. Lo si
  // riconosce dalla data di inizio follow, identica al secondo tra il vecchio
  // nome (sparito) e il nuovo (comparso): quelle coppie non generano eventi.
  if (prevId && reliable) {
    lost = await sql<
      { username: string; was_following_since: string | null }[]
    >`
      insert into instagram.unfollow_events (username, gone_between, was_following_since)
      select prev.username, ${newId}, prev.followed_you_at
      from instagram.followers prev
      where prev.snapshot_id = ${prevId}
        and not exists (
          select 1 from instagram.followers cur
          where cur.snapshot_id = ${newId} and cur.username = prev.username
        )
        and not (
          prev.followed_you_at is not null
          and exists (
            select 1 from instagram.followers ren
            where ren.snapshot_id = ${newId}
              and ren.followed_you_at = prev.followed_you_at
              and not exists (
                select 1 from instagram.followers old
                where old.snapshot_id = ${prevId} and old.username = ren.username
              )
          )
        )
      returning username, was_following_since
    `;

    const gainedRows = await sql`
      insert into instagram.follow_events (username, gained_between)
      select cur.username, ${newId}
      from instagram.followers cur
      where cur.snapshot_id = ${newId}
        and not exists (
          select 1 from instagram.followers prev
          where prev.snapshot_id = ${prevId} and prev.username = cur.username
        )
        and not (
          cur.followed_you_at is not null
          and exists (
            select 1 from instagram.followers ren
            where ren.snapshot_id = ${prevId}
              and ren.followed_you_at = cur.followed_you_at
              and not exists (
                select 1 from instagram.followers now_
                where now_.snapshot_id = ${newId} and now_.username = ren.username
              )
          )
        )
      returning username
    `;

    gained = gainedRows.length;

    // Fuori dal riepilogo gli account non disponibili (disattivati o già
    // segnati a mano): non sono unfollow veri. Restano negli eventi, la vista
    // li classifica.
    if (lost.length > 0) {
      const unavailable = await sql<{ username: string }[]>`
        select username from instagram.unfollow_events_classified
        where gone_between = ${newId} and (vanished or marked_unavailable)
      `;
      const skip = new Set(unavailable.map((r) => r.username));

      lost = lost.filter((u) => !skip.has(u.username));
    }
  }

  if (reliable) {
    // L'export è ora la fonte di verità: le correzioni manuali "ora mi segue"
    // hanno esaurito il loro scopo.
    await sql`delete from instagram.relationship_overrides`;

    // Le spunte "tolto" su profili che non segui più (o che ora ti ricambiano)
    // non significano più niente: senza questa pulizia riemergono già barrate
    // se il profilo rientra nella lista.
    if (followingSnapshotId != null) {
      await sql`
        delete from instagram.marked_unfollowed m
        where not exists (
          select 1 from instagram.following f
          where f.snapshot_id = ${followingSnapshotId}
            and f.username = m.username
        )
      `;
    }
  }

  const fmt = (d: string | null) =>
    d ? new Date(d).toLocaleDateString("it-IT") : null;

  if (lost.length > 0) {
    await sendInstagramDigest({
      kind: "unfollowers",
      date: new Date().toLocaleDateString("it-IT"),
      gained,
      lost: lost.map((u) => ({
        username: u.username,
        since: fmt(u.was_following_since),
      })),
    });
  }

  return {
    snapshotId: newId,
    isFirstSnapshot: prevId === null,
    total: unique.length,
    gained,
    partial: !reliable,
    expected: accountFollowers,
    got: unique.length,
    unfollowers: lost.map((u) => ({
      username: u.username,
      since: fmt(u.was_following_since),
    })),
  };
}
