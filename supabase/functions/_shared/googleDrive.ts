// Lettura di Google Drive con un service account, in SOLA LETTURA.
//
// Il service account è un utente tecnico Google: vede soltanto ciò che viene
// condiviso esplicitamente con lui (qui: la cartella in cui l'Apps Script
// dell'admin sposta gli export Meta). Lo scope `drive.readonly` impedisce
// qualsiasi modifica anche su quella cartella.
//
// Secret richiesto: GOOGLE_SERVICE_ACCOUNT_JSON (il file JSON della chiave,
// incollato per intero nei secret di Supabase). Non va mai nel repo.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const SCOPE = "https://www.googleapis.com/auth/drive.readonly";

export const FOLDER_MIME = "application/vnd.google-apps.folder";

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  size?: string;
};

type ServiceAccount = { client_email: string; private_key: string };

function serviceAccount(): ServiceAccount {
  const raw = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");

  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON not set");
  const sa = JSON.parse(raw) as Partial<ServiceAccount>;

  if (!sa.client_email || !sa.private_key) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON incompleto");
  }

  return sa as ServiceAccount;
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const b64urlJson = (obj: unknown) =>
  b64url(new TextEncoder().encode(JSON.stringify(obj)));

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));

  return crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

// Flusso OAuth "JWT bearer" dei service account: un JWT firmato con la chiave
// privata si scambia con un access token valido un'ora. Nessun refresh token da
// conservare.
export async function getDriveAccessToken(): Promise<string> {
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64urlJson({ alg: "RS256", typ: "JWT" })}.${b64urlJson({
    iss: sa.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const key = await importPrivateKey(sa.private_key);
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      key,
      new TextEncoder().encode(unsigned),
    ),
  );

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64url(signature)}`,
    }),
  });

  if (!res.ok) {
    throw new Error(`Google token error ${res.status}: ${await res.text()}`);
  }

  return ((await res.json()) as { access_token: string }).access_token;
}

// Figli diretti di una cartella (non cestinati), più vecchi per primi.
export async function listChildren(
  token: string,
  folderId: string,
): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken: string | undefined;

  do {
    const qs = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "")}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType, createdTime, size)",
      orderBy: "createdTime",
      pageSize: "1000",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });

    if (pageToken) qs.set("pageToken", pageToken);
    const res = await fetch(`${DRIVE_API}/files?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error(`Drive list error ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as {
      files?: DriveFile[];
      nextPageToken?: string;
    };

    out.push(...(json.files ?? []));
    pageToken = json.nextPageToken;
  } while (pageToken);

  return out;
}

// Tutti i file (non cartelle) sotto una cartella, con il percorso relativo.
// Profondità limitata: l'export Meta ha pochi livelli.
export async function listFilesRecursive(
  token: string,
  folderId: string,
  prefix = "",
  depth = 0,
): Promise<(DriveFile & { path: string })[]> {
  if (depth > 6) return [];
  const out: (DriveFile & { path: string })[] = [];

  for (const f of await listChildren(token, folderId)) {
    const path = `${prefix}${f.name}`;

    if (f.mimeType === FOLDER_MIME) {
      out.push(
        ...(await listFilesRecursive(token, f.id, `${path}/`, depth + 1)),
      );
    } else {
      out.push({ ...f, path });
    }
  }

  return out;
}

export async function downloadFile(
  token: string,
  fileId: string,
): Promise<ArrayBuffer> {
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );

  if (!res.ok) {
    throw new Error(`Drive download error ${res.status}: ${await res.text()}`);
  }

  return res.arrayBuffer();
}
