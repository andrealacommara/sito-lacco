// ========================== NATIVE APP BOOTSTRAP ========================== //
// Avvio della "modalità app" (solo dentro il guscio Capacitor). Tutto è
// importato in modo dinamico: sul web nessuno di questi moduli viene scaricato.

import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { useNativeTabBar } from "@/components/appTabBar";
import { isNativeApp, openExternal } from "@/lib/native";

/**
 * Da chiamare prima del render. Fa passare tutti i `window.open` verso URL
 * esterni da Safari/app di sistema (link universali Spotify, Apple Music,
 * Instagram, biglietti…), così non serve toccare ogni bottone del sito.
 */
export function initNativeApp() {
  if (!isNativeApp) return;

  document.documentElement.dataset.nativeApp = "true";

  const originalOpen = window.open.bind(window);

  window.open = (url?: string | URL, target?: string, features?: string) => {
    const href = url?.toString() ?? "";

    if (/^(https?:|mailto:|tel:)/i.test(href)) {
      void openExternal(href);

      return null;
    }

    return originalOpen(url, target, features);
  };

  // Click su <a target="_blank"> o link esterni: stessa regola.
  document.addEventListener(
    "click",
    (e) => {
      const anchor = (e.target as Element | null)?.closest?.("a[href]");

      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (!/^(https?:|mailto:|tel:)/i.test(anchor.href)) return;
      if (anchor.origin === window.location.origin) return;

      e.preventDefault();
      void openExternal(anchor.href);
    },
    true,
  );
}

/** Hook montato una volta in App: splash, status bar, push, bundle del sito. */
export function useNativeApp() {
  const navigate = useNavigate();
  // useNavigate cambia identità a ogni cambio pagina: l'avvio nativo (listener
  // push, registrazione del token, deep link) deve girare una volta sola, quindi
  // si passa dalla ref invece di rieseguire l'effetto.
  const navigateRef = useRef(navigate);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useNativeTabBar();

  useEffect(() => {
    if (!isNativeApp) return;

    void (async () => {
      const [
        { registerPlugin },
        { StatusBar, Style },
        { initPush },
        { initAppUpdater },
        { App },
      ] = await Promise.all([
        import("@capacitor/core"),
        import("@capacitor/status-bar"),
        import("@/lib/push"),
        import("@/lib/appUpdater"),
        import("@capacitor/app"),
      ]);

      // Testo della status bar leggibile sul tema corrente (data-theme su <html>,
      // impostato da ThemeSwitch e dallo script di bootstrap in index.html).
      const root = document.documentElement;
      // Le pagine immersive (release, live) sono sempre scure: data-force-theme-color.
      const syncStatusBar = () =>
        void StatusBar.setStyle({
          style:
            root.dataset.theme === "light" && !root.dataset.forceThemeColor
              ? Style.Light
              : Style.Dark,
        }).catch(() => undefined);

      syncStatusBar();
      new MutationObserver(syncStatusBar).observe(root, {
        attributes: true,
        attributeFilter: ["data-theme", "data-force-theme-color"],
      });

      // Il sito è pronto: via la splash animata (ios/App/App/LaunchSplashView.swift).
      // Le passa il tema scelto a mano nel sito (24h) per il prossimo avvio.
      const NativeSplash = registerPlugin<{
        hide(options: { theme?: string; expiresAt?: number }): Promise<void>;
      }>("NativeSplash");
      const syncSplash = () => {
        const savedTheme = localStorage.getItem("user-theme");
        const savedAt = Number(localStorage.getItem("user-theme-timestamp"));

        return NativeSplash.hide(
          savedTheme && savedAt
            ? { theme: savedTheme, expiresAt: savedAt + 24 * 60 * 60 * 1000 }
            : {},
        ).catch(() => undefined);
      };

      await syncSplash();
      // Tema cambiato durante l'uso: va salvato subito, o il prossimo avvio
      // mostra la splash col tema vecchio. A splash già chiusa hide() salva e basta.
      new MutationObserver(() => void syncSplash()).observe(root, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });

      void initPush((path) => navigateRef.current(path));
      void initAppUpdater();

      // Link universali https://www.lacco.it/... aperti dall'esterno (Messaggi,
      // Instagram, email) e link lacco://app/<percorso> → stessa pagina nell'app.
      await App.addListener("appUrlOpen", ({ url }) => {
        try {
          const { pathname, search } = new URL(url);

          navigateRef.current(`${pathname || "/"}${search}`);
        } catch {
          /* URL non valido: si ignora */
        }
      });
    })();
  }, []);
}
