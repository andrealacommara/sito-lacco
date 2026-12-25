// ========================== MAIN IMPORTS ========================== //
// Import layout, UI components, and assets used to build the homepage.

import { Card } from "@heroui/react"; // UI component for container
import { Helmet } from "react-helmet-async"; // Helmet for SEO and meta tags

import DefaultLayout from "@/layouts/default"; // General site layout (navbar + footer)
import SpotifyPlayer from "@/components/spotifyPlayer"; // Custom component for Spotify player
import { subtitle } from "@/components/primitives"; // Dynamic typography styles for titles and subtitles
import heroLacco from "@/assets/images/lacco/heroLacco.avif"; // Main artist image
import SmartImage from "@/components/smartImage"; // Optimized image component with automatic loading
import {
  AmazonMusicIcon,
  AppleMusicIcon,
  InstagramIcon,
  SpotifyIcon,
  TikTokIcon,
  YouTubeIcon,
  YouTubeMusicIcon,
} from "@/components/icons";
import {
  siteConfig,
  ARTIST_ID,
  artistSameAs,
  ARTIST_ALTERNATE_NAMES,
  ARTIST_DISAMBIGUATION,
  ARTIST_NATIONALITY,
  ARTIST_LEGAL_NAME,
  ARTIST_BIRTH_DATE,
  ARTIST_BIRTH_PLACE,
} from "@/config/site";
import { albums, isAlbum, singles } from "@/config/catalog";
import { getUpcomingLiveEvents } from "@/config/liveEvents";
import LiveEventCard from "@/components/liveEventCard";
import AlbumCard from "@/components/albumCard";
import AppPromo from "@/components/appPromo";
import SongCard from "@/components/songCard";
import { isNativeApp } from "@/lib/native";
import { useFirstVisit } from "@/utils/useFirstVisit";

// ========================== HOME PAGE COMPONENT ========================== //
// Displays an introduction to the artist and includes a Spotify player.

export default function HomePage() {
  // State that tracks whether the image has been loaded.
  // Used to show a “skeleton” effect until the image is ready.
  const upcomingLive = getUpcomingLiveEvents();
  const isFirstVisit = useFirstVisit();
  // Animazione d'ingresso dell'hero: solo alla prima apertura della pagina.
  const enter = (animation: string) =>
    isFirstVisit ? { animation } : undefined;
  // Tutte le release in pre-save (album + singoli), in ordine cronologico di uscita.
  const presaveReleases = [...albums, ...singles]
    .filter(
      (release) =>
        release.presaveMode === true && !!release.streamingLinks?.hyperfollow,
    )
    .sort((a, b) => a.releaseDate.getTime() - b.releaseDate.getTime());

  return (
    <DefaultLayout>
      {/* ========================== HELMET ========================== */}
      <Helmet>
        <title>Lacco</title>
        <meta
          content="Lacco è un cantante e cantautore Pop, R&B e Hip-Hop. Per chi sente più di quanto riesca a dire. Ascolta la sua musica, scopri i live e rimani aggiornato."
          name="description"
        />
        <meta content="index, follow" name="robots" />
        <link href="https://www.lacco.it" rel="canonical" />
        <link href="https://www.lacco.it" hrefLang="it" rel="alternate" />
        <link
          href="https://www.lacco.it"
          hrefLang="x-default"
          rel="alternate"
        />

        {/* Open Graph */}
        <meta content="profile" property="og:type" />
        <meta content="Lacco" property="og:site_name" />
        <meta content="Lacco" property="og:title" />
        <meta
          content="Lacco è un cantante e cantautore Pop, R&B e Hip-Hop. Per chi sente più di quanto riesca a dire. Ascolta la sua musica, scopri i live e rimani aggiornato."
          property="og:description"
        />
        <meta content="https://www.lacco.it" property="og:url" />
        <meta content="https://www.lacco.it/og-image.jpg" property="og:image" />
        <meta content="Lacco — Cantante e Cantautore" property="og:image:alt" />
        <meta content="it_IT" property="og:locale" />

        {/* Twitter / X */}
        <meta content="summary_large_image" name="twitter:card" />
        <meta content="Lacco" name="twitter:title" />
        <meta
          content="Lacco è un cantante e cantautore Pop, R&B e Hip-Hop. Per chi sente più di quanto riesca a dire."
          name="twitter:description"
        />
        <meta
          content="https://www.lacco.it/og-image.jpg"
          name="twitter:image"
        />

        {/* Structured data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "MusicGroup",
            "@id": ARTIST_ID,
            name: "Lacco",
            alternateName: ARTIST_ALTERNATE_NAMES,
            description:
              "Lacco è un cantante e cantautore Pop, R&B e Hip-Hop. Per chi sente più di quanto riesca a dire.",
            disambiguatingDescription: ARTIST_DISAMBIGUATION,
            genre: ["Pop", "R&B", "Hip-Hop"],
            knowsLanguage: "it",
            foundingLocation: { "@type": "Place", name: ARTIST_NATIONALITY },
            url: "https://www.lacco.it",
            image: "https://www.lacco.it/og-image.jpg",
            member: {
              "@type": "Person",
              name: "Lacco",
              legalName: ARTIST_LEGAL_NAME,
              alternateName: ARTIST_ALTERNATE_NAMES,
              jobTitle: ["Cantante", "Cantautore"],
              nationality: { "@type": "Country", name: ARTIST_NATIONALITY },
              birthDate: ARTIST_BIRTH_DATE,
              birthPlace: { "@type": "Place", name: ARTIST_BIRTH_PLACE },
              url: "https://www.lacco.it",
            },
            sameAs: artistSameAs,
          })}
        </script>
      </Helmet>

      {/* ========================== HERO SECTION ========================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-16 items-center max-w-5xl mx-auto py-8 md:py-12 px-4">
        <div
          className="flex justify-center"
          style={enter("fadeInScale 0.7s ease-out both")}
        >
          <SmartImage
            isBlurred
            priority
            alt="Lacco"
            className="w-full h-full max-w-sm md:max-w-full"
            sizes="(max-width: 768px) 100vw, 50vw"
            src={heroLacco}
            style={{ aspectRatio: "1 / 1" }}
            width={400}
          />
        </div>

        <div className="flex flex-col gap-5 text-center md:text-left">
          <span
            className="text-danger uppercase tracking-[0.2em] text-xs font-bold"
            style={enter("fadeInUp 0.5s ease 0.2s both")}
          >
            Pop · R&B · Hip-Hop
          </span>

          <p
            className="text-3xl lg:text-4xl xl:text-5xl font-bold text-foreground leading-tight font-hero"
            style={enter("fadeInUp 0.6s ease 0.35s both")}
          >
            Per chi sente più di quanto riesca a dire.
          </p>

          <p
            className="text-base lg:text-lg text-default-500 leading-relaxed font-hero"
            style={enter("fadeInUp 0.5s ease 0.5s both")}
          >
            Lacco è un cantante e cantautore che trasforma emozioni, esperienze
            e frammenti di vita in storie da ascoltare.
          </p>
        </div>
      </section>

      {/* ========================== LIVE SECTION ========================== */}

      {upcomingLive.length > 0 && (
        <>
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Lacco dal vivo</h2>
          </div>
          <div className="flex flex-col gap-8">
            {upcomingLive.map((event) => (
              <LiveEventCard key={event.slug} event={event} />
            ))}
          </div>
        </>
      )}

      {/* ========================== SPOTIFY PRE-SAVE SECTION ========================== */}

      {presaveReleases.length > 0 && (
        <>
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Pre-salva la prossima uscita</h2>
          </div>
          <div className="flex flex-col gap-8">
            {presaveReleases.map((release) =>
              isAlbum(release) ? (
                <AlbumCard key={release.slug} album={release} />
              ) : (
                <SongCard key={release.slug} single={release} />
              ),
            )}
          </div>
        </>
      )}

      {/* ========================== IOS APP SECTION ========================== */}
      {/* Solo sul sito: dentro l'app non avrebbe senso */}
      {!isNativeApp && <AppPromo />}

      {/* ========================== LINKS SECTION ========================== */}
      <div className="flex flex-row items-center justify-center py-4 md:py-4">
        <h2 className={subtitle()}>Link</h2>
      </div>
      <div className="flex flex-col gap-4 mx-auto w-full max-w-4xl">
        {/* Riga 1 — piattaforme musicali */}
        <div className="flex flex-col md:flex-row items-center md:items-stretch justify-center w-full gap-4">
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.spotify,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white">
              <SpotifyIcon />
              Spotify
            </Card>
          </button>
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.appleMusic,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white text-nowrap">
              <AppleMusicIcon />
              Apple Music
            </Card>
          </button>
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.amazonMusic,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white text-nowrap">
              <AmazonMusicIcon />
              Amazon Music
            </Card>
          </button>
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.youtubeMusic,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white text-nowrap">
              <YouTubeMusicIcon />
              YouTube Music
            </Card>
          </button>
        </div>
        {/* Riga 2 — social */}
        <div className="flex flex-col md:flex-row items-center md:items-stretch justify-center w-full gap-4">
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.instagram,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white">
              <InstagramIcon />
              Instagram
            </Card>
          </button>
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.tiktok,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white">
              <TikTokIcon />
              TikTok
            </Card>
          </button>
          <button
            className="w-full md:flex-1"
            onClick={() =>
              window.open(
                siteConfig.links.youtube,
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Card className="flex w-full flex-row items-center justify-center p-4 gap-2 hover:bg-danger hover:text-white">
              <YouTubeIcon />
              YouTube
            </Card>
          </button>
        </div>
      </div>

      {/* ========================== SPOTIFY PLAYER SECTION ========================== */}
      <div className="flex flex-row items-center justify-center py-4 md:py-4">
        <h2 className={subtitle()}>Ascolta subito i suoi brani</h2>
      </div>

      {/* Embedded Spotify player via custom component */}
      <SpotifyPlayer
        size="large"
        srcPlayer="https://open.spotify.com/embed/playlist/2OmODLkWLB3F6sPHYQe07g?utm_source=generator"
      />
    </DefaultLayout>
  );
}
