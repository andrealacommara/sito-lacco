// ====================== APNs (Apple Push Notification service) ====================== //
// Invio diretto ad APNs via HTTP/2 con autenticazione a token (.p8), senza
// servizi terzi (niente Firebase). Secrets richiesti in Supabase:
//   APNS_KEY_P8     contenuto del file AuthKey_XXXXXX.p8 (con le righe BEGIN/END)
//   APNS_KEY_ID     Key ID della chiave (10 caratteri)
//   APNS_TEAM_ID    Team ID dell'Apple Developer account
//   APNS_BUNDLE_ID  bundle identifier dell'app (es. it.lacco.app)
// Il token del dispositivo è l'unico dato del destinatario: nessun dato personale.

export type ApnsEnvironment = "sandbox" | "production";

export interface ApnsMessage {
  title: string;
  body: string;
  /** Percorso interno aperto al tap, es. "/live/into-the-laccoverse". */
  url?: string | null;
}

export type ApnsResult =
  | { ok: true }
  // `gone`: token da cancellare (app disinstallata, notifiche revocate, token di
  // un altro ambiente o di un'altra app).
  | { ok: false; gone: boolean; status: number; reason: string };

const HOSTS: Record<ApnsEnvironment, string> = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
};

// Motivi per cui Apple dice che il token non va più usato.
const GONE_REASONS = new Set([
  "BadDeviceToken",
  "Unregistered",
  "DeviceTokenNotForTopic",
  "ExpiredToken",
]);

export function apnsConfigured(): boolean {
  return ["APNS_KEY_P8", "APNS_KEY_ID", "APNS_TEAM_ID", "APNS_BUNDLE_ID"].every(
    (k) => Boolean(Deno.env.get(k)),
  );
}

// ====== JWT provider token (ES256) ====== //
// Apple accetta lo stesso token per un massimo di 60 minuti e rifiuta chi lo
// rigenera troppo spesso (TooManyProviderTokenUpdates): lo si riusa per 50.
let cachedJwt: { token: string; issuedAt: number } | null = null;

function base64Url(bytes: Uint8Array | string): string {
  const raw =
    typeof bytes === "string"
      ? btoa(bytes)
      : btoa(String.fromCharCode(...bytes));

  return raw.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function providerToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  if (cachedJwt && now - cachedJwt.issuedAt < 50 * 60) return cachedJwt.token;

  const pem = Deno.env.get("APNS_KEY_P8")!;
  const der = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const header = base64Url(
    JSON.stringify({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID") }),
  );
  const claims = base64Url(
    JSON.stringify({ iss: Deno.env.get("APNS_TEAM_ID"), iat: now }),
  );
  const signingInput = `${header}.${claims}`;
  // WebCrypto restituisce già la firma in formato r||s (IEEE P1363), quello
  // richiesto da JWS per ES256.
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      new TextEncoder().encode(signingInput),
    ),
  );
  const token = `${signingInput}.${base64Url(signature)}`;

  cachedJwt = { token, issuedAt: now };

  return token;
}

// ====== Send ====== //
export async function sendApns(
  deviceToken: string,
  environment: ApnsEnvironment,
  message: ApnsMessage,
): Promise<ApnsResult> {
  const payload = {
    aps: {
      alert: { title: message.title, body: message.body },
      sound: "default",
    },
    ...(message.url ? { url: message.url } : {}),
  };

  try {
    const res = await fetch(`${HOSTS[environment]}/3/device/${deviceToken}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await providerToken()}`,
        "apns-topic": Deno.env.get("APNS_BUNDLE_ID")!,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) return { ok: true };

    const data = (await res.json().catch(() => ({}))) as { reason?: string };
    const reason = data.reason ?? `HTTP ${res.status}`;

    return {
      ok: false,
      gone: res.status === 410 || GONE_REASONS.has(reason),
      status: res.status,
      reason,
    };
  } catch (err) {
    return { ok: false, gone: false, status: 0, reason: String(err) };
  }
}

/** Invia a molti dispositivi con concorrenza limitata (APNs regge bene ~20). */
export async function sendApnsBatch<T extends { token: string; environment: ApnsEnvironment }>(
  devices: T[],
  message: ApnsMessage,
  concurrency = 20,
): Promise<{
  sent: number;
  failed: number;
  goneTokens: string[];
  /** Token che funzionano solo sull'altro ambiente APNs: da aggiornare nel DB. */
  switched: { token: string; environment: ApnsEnvironment }[];
  errors: string[];
}> {
  let sent = 0;
  const switched: { token: string; environment: ApnsEnvironment }[] = [];
  let failed = 0;
  const goneTokens: string[] = [];
  const errors = new Set<string>();
  let cursor = 0;

  async function worker() {
    while (cursor < devices.length) {
      const device = devices[cursor++];
      let result = await sendApns(device.token, device.environment, message);

      // Un token sandbox (build da Xcode) sull'host di produzione, o viceversa,
      // risponde BadDeviceToken: prima di cancellarlo si prova l'altro ambiente.
      if (!result.ok && result.reason === "BadDeviceToken") {
        const other: ApnsEnvironment =
          device.environment === "production" ? "sandbox" : "production";
        const retry = await sendApns(device.token, other, message);

        if (retry.ok) switched.push({ token: device.token, environment: other });
        result = retry.ok ? retry : result;
      }

      if (result.ok) {
        sent++;
      } else {
        failed++;
        errors.add(result.reason);
        if (result.gone) goneTokens.push(device.token);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, devices.length) }, worker),
  );

  return { sent, failed, goneTokens, switched, errors: [...errors] };
}
