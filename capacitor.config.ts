// ====================== CAPACITOR (APP iOS) ====================== //
// Guscio nativo dell'app iOS. Il sito buildato (dist-app/, generato da
// scripts/make-app-bundle.mjs) è incorporato nell'app; le versioni successive
// arrivano dal deploy su Aruba (src/lib/appUpdater.ts).
//
// Comandi: `npm run app:sync` (build + copia in ios/), `npm run app:open` (Xcode).
// Questo file e la cartella ios/ non entrano nel deploy del sito.

import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "it.lacco.app",
  appName: "Lacco",
  webDir: "dist-app",
  ios: {
    // Le safe area sono gestite dal CSS (env(safe-area-inset-*)).
    contentInset: "never",
    backgroundColor: "#000000",
    // Niente anteprima dei link con long press: è un comportamento da browser.
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      // Lo nasconde il codice web quando React è pronto (useNativeApp).
      launchAutoHide: false,
      launchShowDuration: 3000,
      backgroundColor: "#000000",
      showSpinner: false,
    },
    PushNotifications: {
      // Con l'app aperta la notifica compare comunque come banner.
      // Con l'app aperta la notifica compare comunque come banner e resta nel
      // Centro notifiche ("alert" non è più riconosciuto dal plugin).
      presentationOptions: ["banner", "list", "sound"],
    },
    CapacitorUpdater: {
      // Flusso manuale: decide src/lib/appUpdater.ts quando scaricare/attivare.
      autoUpdate: false,
      // Nessuna telemetria verso server di terzi.
      statsUrl: "",
      appReadyTimeout: 10000,
    },
  },
};

export default config;
