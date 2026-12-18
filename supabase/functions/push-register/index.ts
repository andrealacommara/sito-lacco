import { corsHeaders, jsonResponse } from "../_shared/clients.ts";
import { getSql } from "../_shared/db.ts";
import {
  enforceBodySize,
  enforceRateLimit,
  PUBLIC_BODY_LIMIT,
  type RateLimitRule,
} from "../_shared/rateLimit.ts";

// Endpoint pubblico chiamato dall'app iOS per registrare, aggiornare o
// cancellare il token push del dispositivo. Salva SOLO il token APNs e le
// categorie scelte: nessun dato personale (vedi migration push_devices).
//
// Body JSON:
//   { action: "register", token, environment, topics }
//   { action: "unregister", token }
//
// Il rate limit per IP ferma chi prova a riempire la tabella con token
// inventati; i token falsi verrebbero comunque cancellati al primo invio
// (APNs risponde BadDeviceToken).
const RULES: RateLimitRule[] = [
  { name: "push-register-ip", limit: 30, windowSeconds: 3600, scope: "ip" },
  { name: "push-register", limit: 2000, windowSeconds: 3600, scope: "global" },
];

const TOPICS = ["release", "live", "presave", "video", "news"] as const;
const TOKEN_RE = /^[0-9a-f]{64,200}$/i;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405, origin);
  }

  const tooBig = enforceBodySize(req, PUBLIC_BODY_LIMIT, origin);

  if (tooBig) return tooBig;

  const limited = await enforceRateLimit(req, RULES, origin);

  if (limited) return limited;

  let body: Record<string, unknown>;

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON" }, 400, origin);
  }

  const { action, token, environment, topics } = body;

  if (typeof token !== "string" || !TOKEN_RE.test(token)) {
    return jsonResponse({ ok: false, error: "Token non valido" }, 400, origin);
  }

  const sql = getSql();
  const normalized = token.toLowerCase();

  try {
    if (action === "unregister") {
      await sql`delete from public.push_devices where token = ${normalized}`;

      return jsonResponse({ ok: true }, 200, origin);
    }

    if (action !== "register") {
      return jsonResponse({ ok: false, error: "Azione non valida" }, 400, origin);
    }

    const env = environment === "sandbox" ? "sandbox" : "production";
    const chosen = Array.isArray(topics)
      ? TOPICS.filter((t) => topics.includes(t))
      : [...TOPICS];

    // Nessuna categoria scelta = notifiche spente: si cancella il token invece di
    // tenerlo senza motivo (minimizzazione dei dati).
    if (chosen.length === 0) {
      await sql`delete from public.push_devices where token = ${normalized}`;

      return jsonResponse({ ok: true, topics: [] }, 200, origin);
    }

    await sql`
      insert into public.push_devices (token, platform, environment, topics)
      values (${normalized}, 'ios', ${env}, ${chosen})
      on conflict (token) do update
        set environment = excluded.environment,
            topics = excluded.topics,
            last_seen_at = now()
    `;

    return jsonResponse({ ok: true, topics: chosen }, 200, origin);
  } catch (err) {
    console.error("push-register error:", err);

    return jsonResponse({ ok: false, error: "Errore interno" }, 500, origin);
  }
});
