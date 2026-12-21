import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Suspense, useEffect } from "react";

import {
  AboutPage,
  AdminPage,
  ContactPage,
  EventPage,
  HomePage,
  LivePage,
  MusicPage,
  NewsletterPage,
  NotFoundPage,
  PressKitPage,
  PrivacyPage,
  SettingsPage,
  ReleasePage,
  UnsubscribePage,
  warmupRoutes,
} from "@/routes/pages";
import { useNativeApp } from "@/lib/nativeApp";
import { isNativeApp } from "@/lib/native";

function App() {
  const location = useLocation();

  useNativeApp();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const pathsToWarm = ["/musica", "/chi-sono", "/contatti", "/live"];
    const warm = () => {
      warmupRoutes(pathsToWarm);
      // Nell'app i file sono locali: si caricano tutte le pagine raggiungibili,
      // comprese quelle con slug (concerti, release), così non compare mai il
      // fallback quando ci si arriva la prima volta.
      if (isNativeApp) {
        for (const page of [
          HomePage,
          EventPage,
          ReleasePage,
          NewsletterPage,
          PrivacyPage,
          SettingsPage,
          NotFoundPage,
        ]) {
          void page.preload();
        }
      }
    };

    const idleCallback = (
      window as typeof window & {
        requestIdleCallback?: (cb: () => void) => number;
        cancelIdleCallback?: (handle: number) => void;
      }
    ).requestIdleCallback;
    const cancelIdle = (
      window as typeof window & {
        requestIdleCallback?: (cb: () => void) => number;
        cancelIdleCallback?: (handle: number) => void;
      }
    ).cancelIdleCallback;

    if (
      typeof idleCallback === "function" &&
      typeof cancelIdle === "function"
    ) {
      const idleId = idleCallback(() => warm());

      return () => cancelIdle(idleId);
    }

    const timeoutId = window.setTimeout(warm, 1500);

    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <Suspense
      fallback={
        isNativeApp ? null : (
          <div className="flex items-center justify-center h-screen text-sm text-gray-400">
            Loading...
          </div>
        )
      }
    >
      <Routes>
        {/* Core pages */}
        <Route element={<HomePage />} path="/" />
        <Route element={<MusicPage />} path="/musica" />
        <Route element={<AboutPage />} path="/chi-sono" />
        <Route element={<ContactPage />} path="/contatti" />
        {/* Press kit e admin non fanno parte dell'app iOS */}
        <Route
          element={isNativeApp ? <Navigate replace to="/" /> : <PressKitPage />}
          path="/presskit"
        />

        {/* Newsletter e subscription flow */}
        <Route element={<NewsletterPage />} path="/newsletter" />
        <Route element={<UnsubscribePage />} path="/unsubscribe" />

        {/* Admin (protetto da Supabase Auth) */}
        <Route
          element={isNativeApp ? <Navigate replace to="/" /> : <AdminPage />}
          path="/admin"
        />

        {/* Privacy policy */}
        <Route element={<PrivacyPage />} path="/privacy" />

        {/* App iOS: tab "Impostazioni" */}
        <Route element={<SettingsPage />} path="/impostazioni" />

        {/* Live */}
        <Route element={<LivePage />} path="/live" />
        <Route element={<EventPage />} path="/live/:slug" />

        {/* Release pages: /:slug deve stare DOPO tutte le route specifiche */}
        <Route element={<ReleasePage />} path="/:slug" />

        {/* 404 vero */}
        <Route element={<NotFoundPage />} path="*" />
      </Routes>
    </Suspense>
  );
}

export default App;
