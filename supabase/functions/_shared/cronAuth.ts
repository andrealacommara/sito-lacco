import type postgres from "https://esm.sh/postgres@3.4.5";

import { verifyAdmin } from "./auth.ts";

// Auth delle funzioni chiamate dal pg_cron: header `x-cron-secret` uguale al
// segreto nel Vault (`ig_cron_secret`, letto via DB) OPPURE verifyAdmin per il
// trigger manuale dall'admin. Il rate limit va applicato PRIMA: ogni header
// inventato costa una decrypt del Vault.

export type Caller = "cron" | "admin" | null;

export async function cronOrAdmin(
  req: Request,
  sql: ReturnType<typeof postgres>,
): Promise<Caller> {
  const provided = req.headers.get("x-cron-secret");

  if (provided) {
    try {
      const rows = await sql<{ decrypted_secret: string }[]>`
        select decrypted_secret from vault.decrypted_secrets
        where name = 'ig_cron_secret'
      `;

      if (rows[0]?.decrypted_secret && provided === rows[0].decrypted_secret) {
        return "cron";
      }
    } catch {
      // se il Vault non è leggibile, si ripiega sull'auth admin
    }
  }

  return (await verifyAdmin(req)) ? "admin" : null;
}
