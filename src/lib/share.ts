// ============================ SHARE (APP) ============================ //
// Nell'app iOS il tasto "Condividi" di release ed eventi apre il pannello di
// condivisione di sistema tramite il plugin nativo locale NativeShare
// (ios/App/App/NativeSharePlugin.swift). Il link è sempre quello pubblico
// https://www.lacco.it/...: con i link universali apre l'app a chi ce l'ha.

import { registerPlugin } from "@capacitor/core";

const NativeShare = registerPlugin<{
  share(options: { title?: string; url: string }): Promise<{
    completed: boolean;
  }>;
}>("NativeShare");

/**
 * Condivide un link con il pannello di iOS. Le build dell'app senza il plugin
 * (il codice web arriva anche via aggiornamento del bundle) ripiegano sulla
 * Web Share API di WKWebView.
 */
export async function shareLink(title: string, url: string): Promise<void> {
  try {
    await NativeShare.share({ title, url });
  } catch (error) {
    if ((error as { code?: string }).code !== "UNIMPLEMENTED") return;
    await navigator.share?.({ title, url }).catch(() => undefined);
  }
}
