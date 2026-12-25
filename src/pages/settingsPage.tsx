// ========================== MAIN IMPORTS ========================== //
// Tab "Impostazioni" dell'app iOS: notifiche push per categoria (consenso
// esplicito, guideline 4.5.4), pagine secondarie e link a streaming e social.
// Di norma la schermata è nativa (SwiftUI, src/lib/nativeSettings.ts); se il
// guscio installato non ha il plugin si usa la versione web qui sotto.
// Sul web la route non ha senso: si torna alla home.

import type { SettingsSpec } from "@/lib/nativeSettings";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Switch } from "@heroui/react";

import DefaultLayout from "@/layouts/default";
import { siteConfig } from "@/config/site";
import {
  AmazonMusicIcon,
  AppleMusicIcon,
  InstagramIcon,
  SpotifyIcon,
  TikTokIcon,
  YouTubeIcon,
  YouTubeMusicIcon,
} from "@/components/icons";
import { isNativeApp, openExternal } from "@/lib/native";
import { hasNativeSettings, NativeSettings } from "@/lib/nativeSettings";
import {
  getPermissionState,
  getSavedTopics,
  PUSH_TOPICS_EVENT,
  PUSH_TOPICS,
  setPushTopics,
  type PushTopic,
} from "@/lib/push";

// ========================== CONTENT ========================== //
// `icon`: SF Symbol (schermata nativa). `image`: asset del catalogo iOS con il
// logo della piattaforma; `Icon`: lo stesso logo per la versione web.
const PAGES = [
  { href: "/contatti", label: "Contatti", icon: "envelope" },
  { href: "/newsletter", label: "Newsletter", icon: "newspaper" },
  { href: "/privacy", label: "Privacy", icon: "hand.raised" },
];

const LISTEN = [
  {
    url: siteConfig.links.spotify,
    label: "Spotify",
    image: "brand-spotify",
    Icon: SpotifyIcon,
  },
  {
    url: siteConfig.links.appleMusic,
    label: "Apple Music",
    image: "brand-apple-music",
    Icon: AppleMusicIcon,
  },
  {
    url: siteConfig.links.youtubeMusic,
    label: "YouTube Music",
    image: "brand-youtube-music",
    Icon: YouTubeMusicIcon,
  },
  {
    url: siteConfig.links.amazonMusic,
    label: "Amazon Music",
    image: "brand-amazon-music",
    Icon: AmazonMusicIcon,
  },
];

const FOLLOW = [
  {
    url: siteConfig.links.instagram,
    label: "Instagram",
    image: "brand-instagram",
    Icon: InstagramIcon,
  },
  {
    url: siteConfig.links.tiktok,
    label: "TikTok",
    image: "brand-tiktok",
    Icon: TikTokIcon,
  },
  {
    url: siteConfig.links.youtube,
    label: "YouTube",
    image: "brand-youtube",
    Icon: YouTubeIcon,
  },
];

type ExternalItem = (typeof LISTEN)[number];

const NOTIFICATIONS_FOOTER =
  "Scegli cosa vuoi sapere. Puoi cambiare idea quando vuoi.";
const DENIED_FOOTER =
  "Le notifiche sono disattivate per Lacco. Attivale dalle Impostazioni di iOS.";
const FAILED_FOOTER = "Non sono riuscito a salvare. Riprova tra poco.";

// ========================== PUSH STATE ========================== //
function usePushSettings() {
  const [topics, setTopics] = useState<PushTopic[]>([]);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  // Ultima scelta fatta (anche se non ancora salvata) e numero dell'ultimo tocco.
  const chosenRef = useRef<PushTopic[]>([]);
  const lastToggleRef = useRef(0);
  const savingRef = useRef(false);

  const show = useCallback((next: PushTopic[]) => {
    chosenRef.current = next;
    setTopics(next);
  }, []);

  const load = useCallback(async () => {
    const toggleAtStart = lastToggleRef.current;
    const [saved, permission] = await Promise.all([
      getSavedTopics(),
      getPermissionState(),
    ]);

    // Una scelta in corso di salvataggio è più recente di quella letta qui.
    if (savingRef.current || toggleAtStart !== lastToggleRef.current) return;
    setDenied(permission === "denied");
    show(permission === "granted" ? saved : []);
  }, [show]);

  useEffect(() => {
    void load();
    // Richiesta della prima apertura conclusa mentre la pagina è aperta.
    window.addEventListener(PUSH_TOPICS_EVENT, load);

    return () => window.removeEventListener(PUSH_TOPICS_EVENT, load);
  }, [load]);

  // Lo switch cambia subito; il salvataggio va avanti da solo e, se fallisce, si
  // torna allo stato salvato.
  const toggle = useCallback(
    async (key: PushTopic, on: boolean) => {
      const id = ++lastToggleRef.current;
      const others = chosenRef.current.filter((t) => t !== key);
      const next = on ? [...others, key] : others;

      savingRef.current = true;
      setFailed(false);
      show(next);
      try {
        await setPushTopics(next);
        if (id === lastToggleRef.current) savingRef.current = false;
      } catch (err) {
        // C'è un tocco più recente: l'esito che conta è il suo.
        if (id !== lastToggleRef.current) return;
        savingRef.current = false;
        if (err instanceof Error && err.message === "permission-denied") {
          setDenied(true);
          show([]);
        } else {
          setFailed(true);
          await load();
        }
      }
    },
    [load, show],
  );

  return { topics, denied, failed, toggle };
}

function notificationsFooter(denied: boolean, failed: boolean) {
  if (denied) return DENIED_FOOTER;

  return failed ? FAILED_FOOTER : NOTIFICATIONS_FOOTER;
}

// ========================== NATIVE SCREEN ========================== //
function buildSpec(
  topics: PushTopic[],
  denied: boolean,
  failed: boolean,
): SettingsSpec {
  return {
    title: "Impostazioni",
    sections: [
      {
        id: "notifiche",
        header: "Notifiche",
        footer: notificationsFooter(denied, failed),
        rows: [
          ...PUSH_TOPICS.map(({ key, label, hint }) => ({
            id: `topic:${key}`,
            kind: "toggle" as const,
            title: label,
            subtitle: hint,
            value: topics.includes(key),
            disabled: denied,
          })),
          ...(denied
            ? [
                {
                  id: "system-settings",
                  kind: "external" as const,
                  title: "Apri Impostazioni di iOS",
                  icon: "gear",
                },
              ]
            : []),
        ],
      },
      {
        id: "lacco",
        header: "Lacco",
        rows: PAGES.map(({ href, label, icon }) => ({
          id: `page:${href}`,
          kind: "link" as const,
          title: label,
          icon,
        })),
      },
      ...[
        { id: "ascolta", header: "Ascolta", items: LISTEN },
        { id: "segui", header: "Segui", items: FOLLOW },
      ].map(({ id, header, items }) => ({
        id,
        header,
        rows: items.map(({ url, label, image }) => ({
          id: `url:${url}`,
          kind: "external" as const,
          title: label,
          image,
        })),
      })),
    ],
  };
}

function NativeSettingsScreen() {
  const navigate = useNavigate();
  const { topics, denied, failed, toggle } = usePushSettings();
  const spec = useMemo(
    () => buildSpec(topics, denied, failed),
    [topics, denied, failed],
  );
  // Gli handler degli eventi nativi leggono sempre lo stato più recente.
  const toggleRef = useRef(toggle);

  useEffect(() => {
    toggleRef.current = toggle;
  }, [toggle]);

  // Mostra la schermata all'ingresso nella route, la nasconde all'uscita.
  useEffect(() => {
    const toggleHandle = NativeSettings.addListener(
      "toggle",
      ({ id, value }) => {
        if (id.startsWith("topic:")) {
          void toggleRef.current(id.slice(6) as PushTopic, value);
        }
      },
    );
    const selectHandle = NativeSettings.addListener("select", ({ id }) => {
      if (id === "system-settings") void NativeSettings.openSystemSettings();
      else if (id.startsWith("page:")) navigate(id.slice(5));
      else if (id.startsWith("url:")) void openExternal(id.slice(4));
    });

    return () => {
      void NativeSettings.hide();
      void toggleHandle.then((h) => h.remove());
      void selectHandle.then((h) => h.remove());
    };
  }, [navigate]);

  useEffect(() => {
    void NativeSettings.show(spec);
  }, [spec]);

  return null;
}

// ========================== WEB FALLBACK ========================== //
// Chevron (pagina interna) e freccia (apre un'altra app), come nelle liste iOS.
const Chevron = () => (
  <svg
    aria-hidden
    className="size-4 shrink-0 text-default-400"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={2.2}
    viewBox="0 0 24 24"
  >
    <path d="m9 6 6 6-6 6" />
  </svg>
);

const ExternalArrow = () => (
  <svg
    aria-hidden
    className="size-4 shrink-0 text-default-400"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={2.2}
    viewBox="0 0 24 24"
  >
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

const LIST_CLASS =
  "flex flex-col divide-y divide-default-200/70 dark:divide-white/10 overflow-hidden rounded-[10px] bg-[#f2f2f7] dark:bg-[#1c1c1e]";
const HEADER_CLASS =
  "px-4 text-[13px] font-normal uppercase tracking-wide text-default-500";

function ExternalList({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: ExternalItem[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5">
      <h2 className={HEADER_CLASS} id={id}>
        {title}
      </h2>
      <ul className={LIST_CLASS}>
        {items.map(({ url, label, Icon }) => (
          <li key={label}>
            <button
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-base"
              type="button"
              onClick={() => void openExternal(url)}
            >
              <Icon aria-hidden className="size-6 shrink-0 text-default-600" />
              <span className="flex-1">{label}</span>
              <ExternalArrow />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function WebSettings() {
  const { topics, denied, failed, toggle } = usePushSettings();

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 py-6">
      {/* Large title, come nelle app iOS */}
      <h1 className="px-1 text-[34px] font-bold leading-tight">Impostazioni</h1>

      <section aria-labelledby="notifiche" className="flex flex-col gap-1.5">
        <h2 className={HEADER_CLASS} id="notifiche">
          Notifiche
        </h2>
        <ul className={LIST_CLASS}>
          {PUSH_TOPICS.map(({ key, label, hint }) => (
            <li key={key} className="flex items-center gap-4 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-base" id={`topic-${key}`}>
                  {label}
                </span>
                <span className="text-xs text-default-500">{hint}</span>
              </div>
              <Switch
                aria-labelledby={`topic-${key}`}
                isDisabled={denied}
                isSelected={topics.includes(key)}
                onChange={(on) => void toggle(key, on)}
              >
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch>
            </li>
          ))}
        </ul>
        <p className="px-4 text-[13px] text-default-500">
          {notificationsFooter(denied, failed)}
        </p>
      </section>

      <section aria-labelledby="pagine" className="flex flex-col gap-1.5">
        <h2 className={HEADER_CLASS} id="pagine">
          Lacco
        </h2>
        <ul className={LIST_CLASS}>
          {PAGES.map(({ href, label }) => (
            <li key={href}>
              <Link className="flex items-center px-4 py-3 text-base" to={href}>
                <span className="flex-1">{label}</span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <ExternalList id="ascolta" items={LISTEN} title="Ascolta" />
      <ExternalList id="segui" items={FOLLOW} title="Segui" />
    </div>
  );
}

// ========================== PAGE ========================== //
export default function SettingsPage() {
  if (!isNativeApp) return <Navigate replace to="/" />;

  return (
    <DefaultLayout>
      <Helmet>
        <title>Impostazioni | Lacco</title>
        <meta content="noindex, nofollow" name="robots" />
      </Helmet>
      {hasNativeSettings ? <NativeSettingsScreen /> : <WebSettings />}
    </DefaultLayout>
  );
}
