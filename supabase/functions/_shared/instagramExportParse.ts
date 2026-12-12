import JSZip from "https://esm.sh/jszip@3.10.1";

import type { ExportFollower } from "./instagramImport.ts";
import { normalizeUsername } from "./instagram.ts";

// Parser dell'export Instagram lato server, per l'import automatico da Google
// Drive. Gemello di `parseExportZip` in src/components/admin/instagramSection.tsx
// (stesse regole di riconoscimento dei file e di estrazione degli username):
// se cambia uno, va cambiato anche l'altro.
//
// Lavora su un elenco astratto di file (percorso + lettura del testo), così vale
// sia per uno ZIP sia per una cartella Drive con i JSON già estratti.

export type ExportEntry = { path: string; text: () => Promise<string> };

export type ParsedExport = {
  followers: ExportFollower[];
  following: string[];
};

type SldEntry = { value: string; timestamp: number | null };

// Ricava lo username dall'href Instagram (es. ".../_u/mario.rossi" → "mario.rossi").
function hrefUsername(href: unknown): string | null {
  if (typeof href !== "string") return null;
  const seg = href.split("?")[0].replace(/\/+$/, "").split("/").pop();

  return seg || null;
}

// Raccoglie ricorsivamente OGNI voce con `string_list_data` ovunque nel JSON.
// Lo username può stare in `value` (follower), in `title` (seguiti) o ricavato
// dall'href: l'export Instagram non è uniforme.
function deepStringListValues(node: unknown, out: SldEntry[]): void {
  if (Array.isArray(node)) {
    for (const item of node) deepStringListValues(item, out);

    return;
  }
  if (!node || typeof node !== "object") return;

  const obj = node as Record<string, unknown>;
  const sld = obj.string_list_data;

  if (Array.isArray(sld)) {
    const title =
      typeof obj.title === "string" && obj.title.trim()
        ? obj.title.trim()
        : null;

    for (const s of sld as {
      value?: string;
      href?: string;
      timestamp?: number;
    }[]) {
      const value = normalizeUsername(
        (typeof s?.value === "string" && s.value) ||
          title ||
          hrefUsername(s?.href),
      );

      if (value) out.push({ value, timestamp: s?.timestamp ?? null });
    }
  }
  for (const k in obj) {
    if (k !== "string_list_data") deepStringListValues(obj[k], out);
  }
}

// Percorsi da aprire: solo i JSON plausibili (evita media/ads pesanti).
export function isCandidatePath(path: string): boolean {
  return (
    /\.json$/i.test(path) &&
    (/(^|\/)following(_\d+)?\.json$/i.test(path) ||
      /(^|\/)followers(_\d+)?\.json$/i.test(path) ||
      /followers_and_following/i.test(path))
  );
}

// Un file conta solo se è riconosciuto ESPLICITAMENTE come followers o following,
// per nome file o per chiave JSON (relationships_followers/relationships_following):
// la cartella `followers_and_following/` contiene anche close_friends, blocked,
// restricted, pending_requests… che non devono finire nelle liste.
export async function parseExportEntries(
  entries: ExportEntry[],
): Promise<ParsedExport> {
  const followerMap = new Map<string, string | null>();
  const followingSet = new Set<string>();

  for (const entry of entries) {
    const path = entry.path;

    if (!isCandidatePath(path)) continue;

    const isFollowingFile = /(^|\/)following(_\d+)?\.json$/i.test(path);
    const isFollowersFile = /(^|\/)followers(_\d+)?\.json$/i.test(path);

    let json: unknown;

    try {
      json = JSON.parse(await entry.text());
    } catch {
      continue;
    }

    const obj =
      json && typeof json === "object" && !Array.isArray(json)
        ? (json as Record<string, unknown>)
        : null;
    const followingArr = obj?.relationships_following;
    const followersArr = obj?.relationships_followers;

    const isFollowing = isFollowingFile || Array.isArray(followingArr);
    const isFollowers = isFollowersFile || Array.isArray(followersArr);

    if (!isFollowing && !isFollowers) continue;

    const values: SldEntry[] = [];

    if (isFollowing) {
      deepStringListValues(followingArr ?? json, values);
      for (const e of values) followingSet.add(e.value);
    } else {
      deepStringListValues(followersArr ?? json, values);
      for (const e of values) {
        // Se lo stesso username compare più volte tengo la data, non il null.
        const prev = followerMap.get(e.value);
        const next = e.timestamp
          ? new Date(e.timestamp * 1000).toISOString()
          : null;

        if (prev == null) followerMap.set(e.value, next);
      }
    }
  }

  return {
    followers: [...followerMap.entries()].map(([username, followedYouAt]) => ({
      username,
      followedYouAt,
    })),
    following: [...followingSet],
  };
}

// Elenco dei file di uno ZIP, letti in modo pigro.
export async function zipEntries(data: ArrayBuffer): Promise<ExportEntry[]> {
  const zip = await JSZip.loadAsync(data);

  return Object.keys(zip.files)
    .filter((path) => !zip.files[path].dir)
    .map((path) => ({ path, text: () => zip.files[path].async("string") }));
}
