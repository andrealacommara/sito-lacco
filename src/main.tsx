// ========================== MAIN IMPORTS ========================== //
// Core React libraries, app entry point, and global providers.

import React from "react"; // React core library
import ReactDOM from "react-dom/client"; // ReactDOM for rendering the app into the DOM
import { BrowserRouter } from "react-router-dom"; // Client-side routing
import { HelmetProvider } from "react-helmet-async"; // SEO and dynamic meta tags manager

import App from "./App.tsx"; // Main App component
import { Provider } from "./provider.tsx"; // Global context provider (theme, state, etc.)

import "@/styles/globals.css"; // Global stylesheet
import { ensureMediaKeySystemRobustness } from "@/utils/ensureMediaKeySystemRobustness";
import { initThemeColorSync } from "@/lib/themeColor"; // Sincronizza il theme-color della barra browser col tema reale
import { initNativeApp } from "@/lib/nativeApp"; // Modalità app (solo dentro l'app iOS)
import { isNativeApp } from "@/lib/native";
import "@/config/slugs"; // Side-effect: in dev avvisa su collisioni di slug (reserved/singoli/album)

// ========================== ENTRY POINT ========================== //
/**
 * Main entry point of the React application.
 * Creates the ReactDOM root and mounts the app into the #root element.
 *
 * The app is wrapped in multiple global providers:
 * - React.StrictMode: enables additional checks during development.
 * - BrowserRouter: handles client-side navigation.
 * - HelmetProvider: manages SEO and meta tag updates.
 * - Provider: provides shared context and configuration across the app.
 */
ensureMediaKeySystemRobustness();
initThemeColorSync();
initNativeApp();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* HelmetProvider wraps the app to enable dynamic SEO meta tags */}
    <HelmetProvider>
      {/* BrowserRouter handles the routing logic for the app */}
      {/* Nell'app la pagina si aggiorna subito (niente startTransition): con lo
          swipe indietro iOS toglie l'istantanea prima che una navigazione in
          transizione abbia disegnato, e si vede un fotogramma vuoto. */}
      <BrowserRouter useTransitions={isNativeApp ? false : undefined}>
        {/* Global Provider for shared state, theme, or configurations */}
        <Provider>
          <App />
        </Provider>
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>,
);
