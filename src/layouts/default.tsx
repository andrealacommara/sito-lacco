// ========================== MAIN IMPORTS ========================== //
// Import core components and configurations needed for the main site layout.

import { Link } from "react-router-dom";
import clsx from "clsx";

import { Navbar } from "@/components/navbar";
import AppTabBar from "@/components/appTabBar";
import { BackgroundPattern } from "@/components/backgroundPattern";
import {
  AmazonMusicIcon,
  AppleMusicIcon,
  InstagramIcon,
  SpotifyIcon,
  TikTokIcon,
  YouTubeIcon,
  YouTubeMusicIcon,
} from "@/components/icons.tsx";
import { siteConfig } from "@/config/site.ts";
import { isNativeApp } from "@/lib/native";

// ========================== LAYOUT COMPONENT ========================== //
// Defines the overall page structure:
// - Navbar at the top
// - Main content (injected via `children`)
// - Footer with social links
// Nell'app iOS (modalità app): header fisso con safe area, tab bar in basso al
// posto di menu e footer.

export default function DefaultLayout({
  children,
}: {
  children: React.ReactNode; // Dynamic content of the page
}) {
  return (
    <div className="relative flex flex-col justify-between min-h-screen">
      <BackgroundPattern />
      {/* NAVBAR - Top section */}
      <header
        className={clsx(
          "z-50 border-b border-default-100",
          isNativeApp
            ? "sticky top-0 pt-[env(safe-area-inset-top)] bg-background/80 backdrop-blur supports-backdrop-filter:bg-background/70"
            : "relative md:sticky md:top-0",
        )}
        role="banner"
      >
        <Navbar />
      </header>

      {/* MAIN CONTENT */}
      <main
        className={clsx(
          "container mx-auto max-w-7xl px-6 grow",
          // Spazio per la tab bar (h-14) + safe area del home indicator
          isNativeApp && "pb-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)]",
        )}
        role="main"
      >
        {children}
      </main>

      {isNativeApp && <AppTabBar />}

      {/* FOOTER - Bottom section with newsletter link and social icons */}
      {!isNativeApp && (
        <footer
          className="w-full flex flex-col items-center justify-center py-8 gap-4"
          role="contentinfo"
        >
          <Link
            className="text-xs text-default-500 hover:text-default-700 transition-colors underline underline-offset-2"
            to="/newsletter"
          >
            Iscriviti alla newsletter
          </Link>
          <div className="flex items-center gap-2">
            {/* Each Link opens in a new tab */}
            <button
              aria-label="Vai al profilo Spotify di Lacco"
              title="Spotify"
              onClick={() => window.open(siteConfig.links.spotify, "_blank")}
            >
              <SpotifyIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al profilo Instagram di Lacco"
              title="Instagram"
              onClick={() => window.open(siteConfig.links.instagram, "_blank")}
            >
              <InstagramIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al profilo TikTok di Lacco"
              title="TikTok"
              onClick={() => window.open(siteConfig.links.tiktok, "_blank")}
            >
              <TikTokIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al profilo Apple Music di Lacco"
              title="Apple Music"
              onClick={() => window.open(siteConfig.links.appleMusic, "_blank")}
            >
              <AppleMusicIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al profilo Amazon Music di Lacco"
              title="Amazon Music"
              onClick={() =>
                window.open(siteConfig.links.amazonMusic, "_blank")
              }
            >
              <AmazonMusicIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al profilo YouTube Music di Lacco"
              title="YouTube Music"
              onClick={() =>
                window.open(siteConfig.links.youtubeMusic, "_blank")
              }
            >
              <YouTubeMusicIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
            <button
              aria-label="Vai al canale YouTube di Lacco"
              title="YouTube"
              onClick={() => window.open(siteConfig.links.youtube, "_blank")}
            >
              <YouTubeIcon className="text-default-500 transition-colors duration-300 hover:text-danger dark:hover:text-danger" />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
