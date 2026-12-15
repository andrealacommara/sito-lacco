// Lettura degli export Instagram consegnati da Meta su Dropbox, in SOLA LETTURA.
//
// App Dropbox "Scoped access" con soli permessi files.metadata.read e
// files.content.read. Il refresh token (offline, non scade) si scambia a ogni
// esecuzione con un access token di 4 ore.
//
// Secret richiesti: DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN.
// Opzionale: IG_DROPBOX_PATH (cartella da leggere, es. "/Instagram"; vuoto =
// tutto il Dropbox, che è dedicato solo a questo).

const TOKEN_URL = "https://api.dropbox.com/oauth2/token";
const API = "https://api.dropboxapi.com/2";
const CONTENT = "https://content.dropboxapi.com/2";

type DropboxEntry = {
  ".tag": "file" | "folder" | "deleted";
  id: string;
  name: string;
  path_lower: string;
  path_display: string;
  client_modified?: string;
  server_modified?: string;
  size?: number;
};

export type ExportFile = { id: string; path: string; size: number };

// Un export: una sottocartella `instagram-…` (o comunque la cartella che contiene
// `connections/`), oppure uno ZIP. `exportedAt` è l'ora in cui Meta ha generato i
// file, `uploadedAt` l'ultimo caricamento su Dropbox.
export type ExportUnit = {
  id: string;
  name: string;
  exportedAt: string;
  uploadedAt: string;
  files: ExportFile[];
};

function env(name: string): string {
  const v = Deno.env.get(name);

  if (!v) throw new Error(`${name} not set`);

  return v;
}

export async function getDropboxAccessToken(): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: env("DROPBOX_REFRESH_TOKEN"),
      client_id: env("DROPBOX_APP_KEY"),
      client_secret: env("DROPBOX_APP_SECRET"),
    }),
  });

  if (!res.ok) {
    throw new Error(`Dropbox token error ${res.status}: ${await res.text()}`);
  }

  return ((await res.json()) as { access_token: string }).access_token;
}

async function rpc<T>(token: string, endpoint: string, body: unknown) {
  const res = await fetch(`${API}/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Dropbox ${endpoint} ${res.status}: ${await res.text()}`);
  }

  return (await res.json()) as T;
}

// Tutte le voci sotto `path`, ricorsivamente.
async function listAll(token: string, path: string): Promise<DropboxEntry[]> {
  type Page = { entries: DropboxEntry[]; cursor: string; has_more: boolean };
  const out: DropboxEntry[] = [];
  let page = await rpc<Page>(token, "files/list_folder", {
    path,
    recursive: true,
    include_deleted: false,
    // Meta scrive nella sua cartella app (es. /Applicazioni/Meta), che per
    // Dropbox è una cartella montata con un namespace proprio.
    include_mounted_folders: true,
    limit: 2000,
  });

  out.push(...page.entries);
  while (page.has_more) {
    page = await rpc<Page>(token, "files/list_folder/continue", {
      cursor: page.cursor,
    });
    out.push(...page.entries);
  }

  return out;
}

// Raggruppa i file per export. La cartella di un export è quella che contiene
// `connections/` (oggi `instagram-<utente>-AAAA-MM-GG-…`, dentro `meta-…`);
// uno ZIP fuori da quella struttura è un export a sé.
export async function listExportUnits(
  token: string,
  basePath = Deno.env.get("IG_DROPBOX_PATH") ?? "",
): Promise<ExportUnit[]> {
  const entries = await listAll(token, basePath);
  const folderIds = new Map<string, DropboxEntry>();

  for (const e of entries) {
    if (e[".tag"] === "folder") folderIds.set(e.path_lower, e);
  }

  const units = new Map<string, ExportUnit>();

  const add = (key: string, id: string, name: string, f: DropboxEntry) => {
    const unit = units.get(key) ?? {
      id,
      name,
      exportedAt: f.client_modified ?? f.server_modified ?? "",
      uploadedAt: f.server_modified ?? "",
      files: [],
    };

    if (f.client_modified && f.client_modified < unit.exportedAt) {
      unit.exportedAt = f.client_modified;
    }
    if (f.server_modified && f.server_modified > unit.uploadedAt) {
      unit.uploadedAt = f.server_modified;
    }
    unit.files.push({
      id: f.id,
      path:
        key === f.path_lower
          ? f.name
          : f.path_display.slice(key.length).replace(/^\//, ""),
      size: f.size ?? 0,
    });
    units.set(key, unit);
  };

  for (const f of entries) {
    if (f[".tag"] !== "file") continue;
    const segments = f.path_lower.split("/");
    const idx = segments.indexOf("connections");

    if (idx > 1) {
      const key = segments.slice(0, idx).join("/");
      const folder = folderIds.get(key);

      if (folder) add(key, folder.id, folder.name, f);
    } else if (/\.zip$/i.test(f.name)) {
      add(f.path_lower, f.id, f.name, f);
    }
  }

  // Dal più vecchio: l'ordine cronologico conta per il diff.
  return [...units.values()].sort((a, b) =>
    a.exportedAt.localeCompare(b.exportedAt),
  );
}

export async function downloadFile(
  token: string,
  fileId: string,
): Promise<ArrayBuffer> {
  // L'id (ASCII) evita problemi di escape dei percorsi nell'header.
  const res = await fetch(`${CONTENT}/files/download`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Dropbox-API-Arg": JSON.stringify({ path: fileId }),
    },
  });

  if (!res.ok) {
    throw new Error(
      `Dropbox download error ${res.status}: ${await res.text()}`,
    );
  }

  return res.arrayBuffer();
}
