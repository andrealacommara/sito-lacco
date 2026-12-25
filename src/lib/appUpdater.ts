// ========================== APP WEB BUNDLE SYNC ========================== //
// L'app iOS contiene una copia del sito (avvio immediato e funzionamento
// offline). Ad ogni deploy su Aruba, scripts/make-app-bundle.mjs pubblica uno zip
// del sito + dist/app/bundle.json; qui l'app lo scarica in background e lo
// attiva la volta dopo che va in background o viene riaperta, così l'utente non
// vede mai ricaricarsi la pagina mentre la usa.
//
// Note per la review Apple (vedi docs del plugin @capgo/capacitor-updater):
// - si scarica solo HTML/JS/CSS per la WebView, mai codice nativo (3.3.1(B));
// - nessun testo in UI che parli di "aggiornamenti";
// - durante la review si builda con APP_UPDATES_PAUSED=1 → bundle.json "paused".

import { App } from "@capacitor/app";
import { CapacitorUpdater } from "@capgo/capacitor-updater";

import { isNativeApp, PUBLIC_SITE_URL } from "@/lib/native";

// Versione delle API native che questo codice web si aspetta. Va incrementata
// quando si aggiunge un plugin Capacitor: un'app installata con un guscio più
// vecchio non scarica bundle che userebbero plugin che non ha.
export const NATIVE_API_LEVEL = 1;

const MANIFEST_URL = `${PUBLIC_SITE_URL}/app/bundle.json`;
const CURRENT_VERSION = import.meta.env.VITE_APP_BUNDLE_VERSION as
  string | undefined;

type BundleManifest = {
  version: string;
  url: string;
  /** SHA-256 (hex) dello zip: senza, il plugin rifiuta il download. */
  checksum: string;
  nativeApiLevel: number;
  paused?: boolean;
};

let checking = false;

async function checkForBundle() {
  if (checking) return;
  checking = true;

  try {
    const res = await fetch(MANIFEST_URL, { cache: "no-store" });

    if (!res.ok) return;
    const manifest = (await res.json()) as BundleManifest;

    if (manifest.paused) return;
    if (!manifest.version || manifest.version === CURRENT_VERSION) return;
    if (manifest.nativeApiLevel > NATIVE_API_LEVEL) return;
    // Solo zip serviti dal nostro dominio.
    if (!manifest.url.startsWith(`${PUBLIC_SITE_URL}/app/`)) return;

    // Già scaricato per intero (es. in un avvio precedente): basta rimetterlo in
    // coda. Un download interrotto resta "downloading" e va rifatto.
    const { bundles } = await CapacitorUpdater.list();
    const existing = bundles.find(
      (b) =>
        b.version === manifest.version &&
        (b.status === "success" || b.status === "pending"),
    );
    const bundle =
      existing ??
      (await CapacitorUpdater.download({
        version: manifest.version,
        url: manifest.url,
        checksum: manifest.checksum,
      }));

    await CapacitorUpdater.next({ id: bundle.id });
  } catch (err) {
    console.warn("bundle check failed", err);
  } finally {
    checking = false;
  }
}

/** Da chiamare una volta all'avvio dell'app. */
export async function initAppUpdater() {
  if (!isNativeApp) return;

  // Conferma che il bundle corrente si è avviato: senza questa chiamata il
  // plugin torna da solo alla versione precedente (rollback automatico).
  await CapacitorUpdater.notifyAppReady();

  // Build di prova da Xcode: resta sul bundle locale appena compilato.
  if (import.meta.env.VITE_APP_CHANNEL === "dev") return;

  void checkForBundle();
  await App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) void checkForBundle();
  });
}
