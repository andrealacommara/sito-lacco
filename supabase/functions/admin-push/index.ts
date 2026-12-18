import { requireAdmin } from "../_shared/auth.ts";
import {
  apnsConfigured,
  type ApnsEnvironment,
  sendApnsBatch,
} from "../_shared/apns.ts";
import { corsHeaders, jsonResponse } from "../_shared/clients.ts";
import { getSql } from "../_shared/db.ts";

// Tab "Notifiche" della dashboard admin.
//   GET  → numero di dispositivi (totale, per categoria, per ambiente) e storico
//   POST → broadcast push a tutti i dispositivi iscritti alla categoria scelta
//          body: { topic, title, body, url?, test? }
//          test=true invia solo ai dispositivi "sandbox" (build da Xcode) e non
//          finisce nello storico: serve a provare il testo sul proprio telefono.
// I token che Apple segnala come non validi vengono cancellati subito.

const TOPICS = ["release", "live", "presave", "video", "news"] as const;
const URL_RE = /^\/[A-Za-z0-9/_-]*$/;

type DeviceRow = { token: string; environment: ApnsEnvironment };

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders(origin) });
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return jsonResponse({ ok: false }, 405, origin);
  }

  const denied = await requireAdmin(req, origin);

  if (denied) return denied;

  const sql = getSql();

  // ====== Stats + storico ====== //
  if (req.method === "GET") {
    try {
      const [counts] = await sql`
        select
          count(*)::int as total,
          count(*) filter (where environment = 'sandbox')::int as sandbox,
          count(*) filter (where 'release' = any(topics))::int as release,
          count(*) filter (where 'live' = any(topics))::int as live,
          count(*) filter (where 'presave' = any(topics))::int as presave,
          count(*) filter (where 'video' = any(topics))::int as video,
          count(*) filter (where 'news' = any(topics))::int as news
        from public.push_devices
      `;
      const history = await sql`
        select id, topic, title, body, url, sent_count, failed_count,
               removed_count, created_at
        from public.push_broadcasts
        order by created_at desc
        limit 20
      `;

      return jsonResponse(
        {
          ok: true,
          configured: apnsConfigured(),
          devices: {
            total: counts.total,
            sandbox: counts.sandbox,
            byTopic: {
              release: counts.release,
              live: counts.live,
              presave: counts.presave,
              video: counts.video,
              news: counts.news,
            },
          },
          history: history.map((h) => ({
            id: h.id,
            topic: h.topic,
            title: h.title,
            body: h.body,
            url: h.url,
            sent: h.sent_count,
            failed: h.failed_count,
            removed: h.removed_count,
            createdAt: h.created_at,
          })),
        },
        200,
        origin,
      );
    } catch (err) {
      console.error("admin-push stats error:", err);

      return jsonResponse({ ok: false, error: "Errore interno" }, 500, origin);
    }
  }

  // ====== Broadcast ====== //
  if (!apnsConfigured()) {
    return jsonResponse(
      { ok: false, error: "Chiave APNs non configurata nei secrets" },
      400,
      origin,
    );
  }

  let body: Record<string, unknown>;

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON" }, 400, origin);
  }

  const { topic, title, body: text, url, test } = body;

  if (typeof topic !== "string" || !TOPICS.includes(topic as never)) {
    return jsonResponse({ ok: false, error: "Categoria non valida" }, 400, origin);
  }
  if (typeof title !== "string" || !title.trim() || title.length > 100) {
    return jsonResponse({ ok: false, error: "Titolo 1-100 caratteri" }, 400, origin);
  }
  if (typeof text !== "string" || !text.trim() || text.length > 400) {
    return jsonResponse({ ok: false, error: "Testo 1-400 caratteri" }, 400, origin);
  }
  if (url != null && url !== "" && (typeof url !== "string" || !URL_RE.test(url))) {
    return jsonResponse(
      { ok: false, error: "Link interno non valido (es. /live/slug)" },
      400,
      origin,
    );
  }

  const isTest = test === true;
  const link = typeof url === "string" && url ? url : null;

  try {
    const devices = isTest
      ? await sql<DeviceRow[]>`
          select token, environment from public.push_devices
          where environment = 'sandbox'
        `
      : await sql<DeviceRow[]>`
          select token, environment from public.push_devices
          where ${topic} = any(topics)
        `;

    const result = await sendApnsBatch(devices, {
      title: title.trim(),
      body: text.trim(),
      url: link,
    });

    if (result.goneTokens.length > 0) {
      await sql`delete from public.push_devices where token in ${sql(result.goneTokens)}`;
    }

    for (const { token, environment } of result.switched) {
      await sql`update public.push_devices set environment = ${environment} where token = ${token}`;
    }

    if (!isTest) {
      await sql`
        insert into public.push_broadcasts
          (topic, title, body, url, sent_count, failed_count, removed_count)
        values
          (${topic}, ${title.trim()}, ${text.trim()}, ${link},
           ${result.sent}, ${result.failed}, ${result.goneTokens.length})
      `;
    }

    return jsonResponse(
      {
        ok: true,
        test: isTest,
        targeted: devices.length,
        sent: result.sent,
        failed: result.failed,
        removed: result.goneTokens.length,
        errors: result.errors.slice(0, 5),
      },
      200,
      origin,
    );
  } catch (err) {
    console.error("admin-push send error:", err);

    return jsonResponse({ ok: false, error: "Errore interno" }, 500, origin);
  }
});
