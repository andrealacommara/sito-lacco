// ====================== CSP SCRIPT HASHES ====================== //
// Sostituisce __CSP_SCRIPT_HASHES__ in dist/.htaccess con gli hash SHA-256 degli
// script inline presenti negli HTML prerenderizzati (oggi: il bootstrap del tema
// in index.html). Così la CSP resta senza 'unsafe-inline' e si aggiorna da sola
// quando lo script cambia. Va eseguito DOPO prerender.mjs.

import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve("dist");
const HTACCESS = path.join(DIST, ".htaccess");
const PLACEHOLDER = "__CSP_SCRIPT_HASHES__";

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => {
      const full = path.join(dir, e.name);

      if (e.isDirectory()) return htmlFiles(full);

      return e.name.endsWith(".html") ? [full] : [];
    }),
  );

  return nested.flat();
}

const SCRIPT_RE = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const hashes = new Set();

for (const file of await htmlFiles(DIST)) {
  const html = await readFile(file, "utf8");

  for (const [, attrs, body] of html.matchAll(SCRIPT_RE)) {
    // Script esterni (src) e blocchi dati (JSON-LD) non servono di hash.
    if (/\bsrc=/.test(attrs) || /application\/ld\+json/.test(attrs)) continue;
    if (!body.trim()) continue;

    const digest = createHash("sha256").update(body, "utf8").digest("base64");

    hashes.add(`'sha256-${digest}'`);
  }
}

const htaccess = await readFile(HTACCESS, "utf8");

if (!htaccess.includes(PLACEHOLDER)) {
  throw new Error(`generate-csp: ${PLACEHOLDER} non trovato in dist/.htaccess`);
}

await writeFile(
  HTACCESS,
  htaccess.replaceAll(PLACEHOLDER, [...hashes].join(" ")),
);

console.log(`CSP → dist/.htaccess (${hashes.size} script inline ammessi)`);
