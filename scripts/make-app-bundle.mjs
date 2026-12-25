// ====================== APP iOS: WEB BUNDLE ====================== //
// Prepara il sito per l'app iOS (Capacitor), DOPO tutto il resto del postbuild:
//  1) dist-app/  → copia di dist/ senza i file che servono solo al web
//                  (è la cartella `webDir` che `npx cap sync` copia nell'app);
//  2) dist/app/bundle-<version>.zip + dist/app/bundle.json → pubblicati su Aruba
//     col deploy, l'app li scarica per allinearsi al sito (src/lib/appUpdater.ts).
//
// APP_UPDATES_PAUSED=1 scrive "paused": true nel manifest: da usare mentre una
// build è in review da Apple, così il reviewer vede esattamente il binario inviato.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ZipFile } from "yazl";

const DIST = path.resolve("dist");
const OUT = path.resolve("dist-app");
const APP_DIR = path.join(DIST, "app");
const SITE_URL = "https://www.lacco.it";

// Livello API nativo richiesto dal codice web: tenere allineato con
// NATIVE_API_LEVEL in src/lib/appUpdater.ts.
const appUpdaterSrc = fs.readFileSync("src/lib/appUpdater.ts", "utf8");
const nativeApiLevel = Number(
  /NATIVE_API_LEVEL\s*=\s*(\d+)/.exec(appUpdaterSrc)?.[1] ?? "1",
);

const { version } = JSON.parse(
  fs.readFileSync(path.join(APP_DIR, "version.json"), "utf8"),
);

// File e cartelle che nell'app non servono (SEO, server, download pesanti,
// pagine di altre app).
const EXCLUDE = [
  /^app(\/|$)/,
  /^takemytask(\/|$)/,
  /^\.vite(\/|$)/,
  /^\.htaccess$/,
  /^presskit-files\/HQ\/.*\.zip$/,
  /^robots\.txt$/,
  /^sitemap.*\.xml$/,
  /^llms.*\.txt$/,
  /^browserconfig\.xml$/,
  /^og-.*\.jpg$/,
];

// Immagini pesanti: oltre questa soglia sono gli originali in alta risoluzione
// scaricabili (foto live, press kit), che l'app apre da lacco.it (webAssetUrl).
const MAX_ASSET_BYTES = 1.5 * 1024 * 1024;

function walk(dir, base = "") {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = base ? `${base}/${entry.name}` : entry.name;

    if (EXCLUDE.some((re) => re.test(rel))) return [];
    if (entry.isDirectory()) return walk(path.join(dir, entry.name), rel);

    if (!entry.isFile()) return [];
    if (fs.statSync(path.join(dir, entry.name)).size > MAX_ASSET_BYTES) return [];

    return [rel];
  });
}

// La WebView di iOS 16+ legge AVIF: dove un'immagine esiste anche in AVIF, le
// varianti WebP/JPEG (fallback per browser vecchi) nell'app non servono.
// I nomi sono "<nome>-<hash>.<ext>": si confronta <nome>.
const stem = (rel) => rel.replace(/-[\w-]{8}\.\w+$/, "");
const all = walk(DIST);
const withAvif = new Set(all.filter((f) => f.endsWith(".avif")).map(stem));
const files = all.filter(
  (f) =>
    !(/^assets\/.*\.(webp|jpe?g)$/.test(f) && withAvif.has(stem(f))),
);

// ====== 1) dist-app ====== //
fs.rmSync(OUT, { recursive: true, force: true });
for (const rel of files) {
  const target = path.join(OUT, rel);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(DIST, rel), target);
}

// ====== 2) zip + manifest ====== //
const zipName = `bundle-${version}.zip`;
const zip = new ZipFile();

for (const rel of files) {
  zip.addFile(path.join(DIST, rel), rel, { compress: true });
}
zip.end();

await new Promise((resolve, reject) => {
  zip.outputStream
    .pipe(fs.createWriteStream(path.join(APP_DIR, zipName)))
    .on("close", resolve)
    .on("error", reject);
});

// Il plugin @capgo/capacitor-updater accetta lo zip solo se lo SHA-256 coincide.
const checksum = createHash("sha256")
  .update(fs.readFileSync(path.join(APP_DIR, zipName)))
  .digest("hex");

fs.writeFileSync(
  path.join(APP_DIR, "bundle.json"),
  JSON.stringify(
    {
      version,
      url: `${SITE_URL}/app/${zipName}`,
      checksum,
      nativeApiLevel,
      paused: process.env.APP_UPDATES_PAUSED === "1",
    },
    null,
    2,
  ),
);

const sizeMb = (fs.statSync(path.join(APP_DIR, zipName)).size / 1e6).toFixed(1);

console.log(`App bundle → dist-app/ (${files.length} file), app/${zipName} (${sizeMb} MB)`);
