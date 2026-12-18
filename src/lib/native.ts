// ========================== NATIVE APP DETECTION ========================== //
// La "modalità app" si attiva SOLO dentro il guscio Capacitor (app iOS), non in
// base al dispositivo: Safari su iPhone continua a vedere il sito mobile di sempre.

import { Capacitor } from "@capacitor/core";

/** true quando il codice gira dentro l'app iOS (Capacitor), false sul web. */
export const isNativeApp = Capacitor.isNativePlatform();

/** URL pubblico del sito: dentro l'app `window.location.origin` è capacitor://localhost. */
export const PUBLIC_SITE_URL = "https://www.lacco.it";

/**
 * URL di un file del sito servito da lacco.it anche dentro l'app. Per i file
 * originali in alta risoluzione (download di foto live e press kit), che non
 * sono inclusi nell'app per tenerla leggera (scripts/make-app-bundle.mjs).
 */
export function webAssetUrl(path: string): string {
  return isNativeApp && path.startsWith("/")
    ? `${PUBLIC_SITE_URL}${path}`
    : path;
}

/**
 * Apre un link esterno. Nell'app passa da Safari/app di sistema: i link
 * universali (open.spotify.com, music.apple.com, instagram.com…) aprono
 * direttamente l'app corrispondente se installata. Sul web apre una nuova tab.
 */
export async function openExternal(url: string): Promise<void> {
  if (!isNativeApp) {
    window.open(url, "_blank", "noopener,noreferrer");

    return;
  }

  const { AppLauncher } = await import("@capacitor/app-launcher");

  await AppLauncher.openUrl({ url });
}
