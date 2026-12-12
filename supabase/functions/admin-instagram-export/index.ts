import { corsHeaders, jsonResponse } from "../_shared/clients.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { enforceBodySize } from "../_shared/rateLimit.ts";
import { getSql } from "../_shared/db.ts";
import {
  type ExportFollower,
  importExport,
  normalizeExport,
} from "../_shared/instagramImport.ts";

// POST on-demand dall'admin. Riceve il JSON GIÀ parsato dal client (lo ZIP non
// arriva mai al server) e lo passa a `importExport`, la stessa logica usata
// dall'import automatico da Google Drive.

// L'export IG di un account con decine di migliaia di follower resta ben sotto
// questa soglia. Serve solo a impedire che un corpo arbitrariamente grande venga
// bufferizzato e trasformato in insert bulk.
const MAX_BODY_BYTES = 10 * 1024 * 1024;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Metodo non valido" }, 405, origin);
  }
  const denied = await requireAdmin(req, origin);

  if (denied) return denied;

  const tooBig = enforceBodySize(req, MAX_BODY_BYTES, origin);

  if (tooBig) return tooBig;

  let followers: ExportFollower[];
  let following: string[] = [];

  try {
    const body = (await req.json()) as {
      followers?: ExportFollower[];
      following?: { username: string }[];
    };

    ({ followers, following } = normalizeExport(
      body.followers,
      body.following,
    ));
  } catch {
    return jsonResponse({ ok: false, error: "JSON non valido" }, 400, origin);
  }

  if (followers.length === 0) {
    return jsonResponse(
      { ok: false, error: "Nessun follower nel file" },
      400,
      origin,
    );
  }

  try {
    const result = await importExport(getSql(), followers, following);

    return jsonResponse({ ok: true, ...result }, 200, origin);
  } catch (e) {
    return jsonResponse({ ok: false, error: String(e) }, 500, origin);
  }
});
