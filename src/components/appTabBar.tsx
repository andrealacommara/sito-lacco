// ========================== MAIN IMPORTS ========================== //
// Tab bar dell'app iOS (modalità app), al posto del menu e del footer del sito.
// Di norma è la UITabBar nativa (src/lib/nativeTabBar.ts): qui si sincronizza
// solo la tab attiva con la route. Se il plugin nativo manca, si disegna una
// tab bar web equivalente.

import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import clsx from "clsx";

import { hasNativeSettings, NativeSettings } from "@/lib/nativeSettings";
import { hasNativeTabBar, NativeTabBar } from "@/lib/nativeTabBar";
import { preloadRoute } from "@/routes/pages";

// ========================== TABS ========================== //
// `icon`/`selectedIcon` sono SF Symbols per la tab bar nativa.
export const APP_TABS = [
  { id: "/", title: "Home", icon: "house", selectedIcon: "house.fill" },
  {
    id: "/musica",
    title: "Musica",
    icon: "music.note",
    selectedIcon: "music.note",
  },
  { id: "/live", title: "Live", icon: "ticket", selectedIcon: "ticket.fill" },
  {
    id: "/chi-sono",
    title: "Su Lacco",
    icon: "person.crop.circle",
    selectedIcon: "person.crop.circle.fill",
  },
  {
    id: "/impostazioni",
    title: "Impostazioni",
    icon: "gearshape",
    selectedIcon: "gearshape.fill",
  },
];

// Una tab è attiva anche sulle sue pagine figlie (es. /live/slug). Le pagine
// release (/:slug) appartengono a "Musica"; contatti/newsletter/privacy a
// "Impostazioni", da cui si aprono.
export function activeTab(pathname: string): string {
  if (pathname === "/") return "/";
  if (pathname.startsWith("/live")) return "/live";
  if (pathname.startsWith("/chi-sono")) return "/chi-sono";
  if (
    ["/impostazioni", "/contatti", "/privacy", "/newsletter"].some((p) =>
      pathname.startsWith(p),
    )
  ) {
    return "/impostazioni";
  }

  return "/musica";
}

// ========================== NATIVE BRIDGE ========================== //
/**
 * Montato una volta in App: mostra la UITabBar nativa, naviga al tocco e tiene
 * allineate tab attiva e tema. Non fa nulla sul web o senza plugin.
 */
export function useNativeTabBar() {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const { pathname } = useLocation();
  const current = activeTab(pathname);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    if (!hasNativeTabBar) return;

    void NativeTabBar.show({ items: APP_TABS });
    const handle = NativeTabBar.addListener("select", ({ id }) => {
      // Già sulla radice della sezione: solo in cima, senza una seconda voce in
      // cronologia (lo swipe indietro sembrerebbe non fare nulla).
      if (window.location.pathname === id) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        navigateRef.current(id);
      }
    });

    // La tab bar segue il tema del sito (non quello di sistema).
    const root = document.documentElement;
    const syncStyle = () => {
      const darkTheme = root.dataset.theme !== "light";

      // Sulle pagine immersive (sempre scure) anche la tab bar va in scuro.
      void NativeTabBar.setStyle({
        dark: darkTheme || Boolean(root.dataset.forceThemeColor),
      });
      // La schermata Impostazioni nativa segue il tema scelto sul sito.
      if (hasNativeSettings) void NativeSettings.setStyle({ dark: darkTheme });
    };
    const observer = new MutationObserver(syncStyle);

    syncStyle();
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme", "data-force-theme-color"],
    });

    return () => {
      observer.disconnect();
      void handle.then((h) => h.remove());
    };
  }, []);

  useEffect(() => {
    if (hasNativeTabBar) void NativeTabBar.select({ id: current });
  }, [current]);
}

// ========================== ICONS (fallback web) ========================== //
const iconProps = {
  "aria-hidden": true,
  className: "size-6",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  strokeWidth: 1.8,
  viewBox: "0 0 24 24",
};

const WEB_ICONS: Record<string, React.ReactNode> = {
  "/": (
    <svg {...iconProps}>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  ),
  "/musica": (
    <svg {...iconProps}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  ),
  "/live": (
    <svg {...iconProps}>
      <path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 0 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" />
      <path d="M14 5v2M14 11v2M14 17v2" />
    </svg>
  ),
  "/chi-sono": (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.2 18.2a7 7 0 0 1 11.6 0" />
    </svg>
  ),
  "/impostazioni": (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
};

// ========================== COMPONENT (fallback web) ========================== //
export default function AppTabBar() {
  const current = activeTab(useLocation().pathname);

  // Con la tab bar nativa non si disegna nulla: lo spazio in fondo alla pagina
  // (pb nel layout) resta, perché la UITabBar sta sopra la WebView.
  if (hasNativeTabBar) return null;

  return (
    <nav
      aria-label="Navigazione principale"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-default-200 bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/75 pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex h-14">
        {APP_TABS.map(({ id, title }) => {
          const active = current === id;

          return (
            <li key={id} className="flex-1">
              <Link
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                  active ? "text-danger" : "text-default-500",
                )}
                to={id}
                onTouchStart={() => preloadRoute(id)}
              >
                {WEB_ICONS[id]}
                {title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
