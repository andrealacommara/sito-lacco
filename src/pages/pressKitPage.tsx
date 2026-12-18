// ========================== MAIN IMPORTS ========================== //
// Import style functions, layout, and custom components for the “PressKit” page.
import { Helmet } from "react-helmet-async"; // Helmet for SEO and meta tags
import { Skeleton, Card, Button } from "@heroui/react"; // HeroUI v3 components
import { useState } from "react"; // React hook for local state management

import heroLacco from "@/assets/images/lacco/heroLacco.avif"; // Main artist image
import {
  AmazonMusicIcon,
  AppleMusicIcon,
  InstagramIcon,
  Logo,
  SpotifyIcon,
  TikTokIcon,
  YouTubeIcon,
  YouTubeMusicIcon,
} from "@/components/icons"; // Artist logo
import { title, subtitle } from "@/components/primitives"; // Dynamic typography styles for titles and subtitles
import SmartImage from "@/components/smartImage"; // Optimized image component with automatic loading
import DefaultLayout from "@/layouts/default"; // General site layout (navbar + footer)
import CountUp from "@/components/countUp"; // Component for count up effect
import { pressKitStats } from "@/config/pressKitStats"; // Stats
import { singles } from "@/config/catalog"; // Discography
import PressKitSongCard from "@/components/pressKitSongCard"; //UI component for songs card
import { pressKitPhotos } from "@/config/pressKitPhotos";
import PressKitPhotoModal from "@/components/pressKitPhotoModal";
import { siteConfig } from "@/config/site";
import nokoruMonoArtwork from "@/assets/images/presskit/nokoruMonoArtwork.avif";
import yukuMonoArtwork from "@/assets/images/presskit/yukuMonoArtwork.avif";
import logoLaccoSVG from "@/assets/images/presskit/logo/logo-lacco.svg";
import logoLaccoPNG from "@/assets/images/presskit/logo/logo-lacco.png";
import { webAssetUrl } from "@/lib/native";

// Shared "refined light card" token aligned with the post-HeroUI-v3 aesthetic
// (subtle border + shadow + rounded), kept on a light background for readability.
const cardClass =
  "rounded-2xl border border-default-100 shadow-lg mx-auto w-full max-w-4xl";
// Small uppercase red eyebrow label used across the site (see albumCard).
const eyebrowClass = "text-danger uppercase tracking-[0.2em] text-xs font-bold";

export default function PressKitPage() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <DefaultLayout>
      <Helmet>
        {/* Prevent indexing (private page) */}
        <meta content="noindex, nofollow" name="robots" />
        <title>Lacco | Press Kit</title>
      </Helmet>
      {/* ========================== INTRO SECTION ========================== */}
      <section className="flex flex-row text-center justify-center gap-4 py-8 md:py-10">
        <h1 className={title()}>Press Kit</h1>
      </section>
      {/* ============================ HERO SECTION ============================ */}
      <section id="presskit-hero">
        <Card
          className={`flex flex-col md:flex-row items-center md:items-center justify-center md:justify-center p-2 md:p-4 ${cardClass}`}
        >
          <div
            className="p-4 md:p-4 w-fit md:w-full items-center"
            style={{ animation: "fadeInScale 0.7s ease-out both" }}
          >
            {/* Visual placeholder while the image is loading */}
            {!isLoaded && (
              <Skeleton className="absolute inset-0 rounded-lg">
                <div className="h-full w-full bg-default-300 rounded-lg" />
              </Skeleton>
            )}
            <SmartImage
              isBlurred
              priority
              alt="Lacco" // Alt text for accessibility
              className="item-center"
              sizes="500px"
              src={heroLacco} // Imported image
              style={{ aspectRatio: "1 / 1" }}
              width={500}
              onError={() => setIsLoaded(true)} // Avoid stuck skeleton if image fails to load
              onLoad={() => setIsLoaded(true)} // Removes skeleton when the image is fully loaded
            />
          </div>

          <div
            className="flex flex-col items-center text-center md:text-left md:items-start gap-3 p-2 md:p-4 font-display"
            style={{ animation: "fadeInUp 0.6s ease 0.15s both" }}
          >
            <span className={eyebrowClass}>Press Kit ufficiale</span>
            <Logo
              aria-label="Logo ufficiale di Lacco"
              className="item-center max-w-full"
              size={250}
            />
            <p className="text-base text-default-500 md:text-lg">
              Usa il ritratto e il logotipo per articoli, interviste e materiali
              promozionali.
            </p>
          </div>
        </Card>
      </section>
      {/* ============================ BIO SECTION ============================= */}
      <section className="pt-8" id="presskit-bio">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Biografia</h2>
          </div>
          <Card
            className={`p-2 md:p-4 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <div className="p-4">
              <h3 className={`${eyebrowClass} mb-2`}>Full Bio</h3>
              <p className="text-base leading-relaxed">
                Lacco, nome d’arte di Andrea La Commara (Torino, ’99),
                costruisce la sua musica intorno alle emozioni umane: le crepe,
                i dettagli, i pensieri che cambiano forma quando nessuno li
                ascolta. La sua scrittura nasce dall’osservazione — prima di sé,
                poi degli altri — e trasforma esperienze quotidiane in immagini
                nitide e racconti emotivi.
                <br />
                Dopo gli esordi come Checkmate, anni dedicati a imparare a
                produrre e a scrivere, sceglie di ripartire dal proprio nome e
                da una visione più consapevole. Ogni brano diventa un tassello
                di un percorso personale che parla di crescita, identità,
                relazioni e fragilità condivise.
                <br />
                Nel 2026 presenta
                <em className="text-danger px-1">nokoru mono</em>, il suo EP di
                debutto: un progetto che esplora ciò che resta dentro di noi, il
                mondo interiore che si muove anche quando tutto sembra fermo. Un
                disco introspettivo, vicino al contemporary R&amp;B, costruito
                su una ricerca emotiva sincera e mai estetizzata.
                <br />
                Il progetto dialoga con il capitolo complementare
                <em className="text-danger px-1">yuku mono</em>, previsto per il
                futuro. Se <em>nokoru mono</em> racconta ciò che accade dentro,{" "}
                <em>yuku mono </em>
                osserva ciò che accade fuori: vite altrui, storie incrociate,
                piccoli movimenti che rivelano quanto le persone siano diverse
                solo in superficie. Insieme formano una riflessione più ampia su
                ciò che tratteniamo e ciò che lasciamo andare.
              </p>
            </div>
          </Card>
          <Card
            className={`p-2 md:p-4 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease 0.1s both" }}
          >
            <div className="p-4">
              <h3 className={`${eyebrowClass} mb-2`}>Short Bio</h3>
              <p className="text-base leading-relaxed text-default-600">
                Lacco (Torino, ’99) racconta ciò che si muove dentro e intorno
                alle persone attraverso un R&amp;B introspettivo e narrativo.
                Nel 2026 pubblica
                <em className="text-danger px-1">nokoru mono</em>, un EP che
                indaga ciò che resta nelle emozioni e nei pensieri. Il progetto
                proseguirà con
                <em className="text-danger px-1">yuku mono</em>, dedicato invece
                alle storie degli altri. Due prospettive, una sola direzione:
                illuminare ciò che spesso rimane in ombra, trasformandolo in
                immagini emotive e sincere.
              </p>
            </div>
          </Card>
        </div>
      </section>
      {/* ============================ HIGHLIGHTS ============================== */}
      <section className="pt-8" id="presskit-highlights">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Highlights</h2>
          </div>
          <Card
            className={`p-2 md:p-4 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <section className="grid grid-cols-2 md:grid-cols-4 gap-10 text-center p-4">
              <div>
                <div className="text-4xl font-semibold font-display text-default-700">
                  <CountUp
                    duration={1000}
                    end={pressKitStats.monthlyListeners}
                  />
                </div>
                <p className="text-default-500">Ascoltatori mensili</p>
              </div>

              <div>
                <div className="text-4xl font-semibold font-display text-default-700">
                  <CountUp duration={1000} end={pressKitStats.totalStreams} />
                </div>
                <p className="text-default-500">Stream totali</p>
              </div>

              <div>
                <div className="text-4xl font-semibold font-display text-default-700">
                  <CountUp
                    duration={1000}
                    end={pressKitStats.spotifyFollowers}
                  />
                </div>
                <p className="text-default-500">Followers Spotify</p>
              </div>

              <div>
                <div className="text-4xl font-semibold font-display text-default-700">
                  <CountUp
                    duration={1000}
                    end={
                      singles.filter((song) => song.presaveMode === false)
                        .length
                    }
                  />
                </div>
                <p className="text-default-500">Brani pubblicati</p>
              </div>
            </section>
            <section className="p-4">
              <ul className="text-default-600 text-base leading-relaxed flex flex-col">
                <li>
                  <strong className="text-danger">Città principali:</strong>{" "}
                  Torino • Milano • Roma • Napoli • Bologna
                </li>
                <li>
                  <strong className="text-danger">Audience principale:</strong>{" "}
                  18–34 anni, ascoltatori attenti ai testi e alla ricerca
                  emotiva
                </li>
                <li>
                  <strong className="text-danger">Paesi principali:</strong>{" "}
                  Italia • Svizzera • Germania
                </li>
                <li>
                  <strong className="text-danger">Genere e identità:</strong>{" "}
                  R&B contemporaneo con influenze urban e un approccio pop
                  introspettivo
                </li>
                <li>
                  <strong className="text-danger">Estetica:</strong> minimale e
                  contemporanea
                </li>
                <li>
                  <strong className="text-danger">Focus narrativo:</strong>{" "}
                  fragilità, relazioni, identità e vissuto personale trasformato
                  in immagini nitide
                </li>
              </ul>
            </section>
          </Card>
        </div>
      </section>

      {/* ============================ PROJECT SECTION ============================ */}
      <section className="pt-8" id="presskit-project">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Il progetto artistico</h2>
          </div>

          <Card
            className={`p-6 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <div className="flex flex-col md:flex-row gap-8 pb-4">
              <div
                className="flex flex-col items-center font-display"
                style={{ animation: "fadeInScale 0.7s ease-out both" }}
              >
                <SmartImage
                  priority
                  alt="nokru mono" // Alt text for accessibility
                  className="item-center"
                  sizes="500px"
                  src={nokoruMonoArtwork} // Imported image
                  style={{ aspectRatio: "1 / 1" }}
                  width={500}
                  onError={() => setIsLoaded(true)} // Avoid stuck skeleton if image fails to load
                  onLoad={() => setIsLoaded(true)} // Removes skeleton when the image is fully loaded
                />
                <em className="text-danger pt-2">nokoru mono</em>
              </div>
              <div
                className="flex flex-col items-center font-display"
                style={{ animation: "fadeInScale 0.7s ease-out 0.1s both" }}
              >
                <SmartImage
                  priority
                  alt="yuku mono" // Alt text for accessibility
                  className="item-center"
                  sizes="500px"
                  src={yukuMonoArtwork} // Imported image
                  style={{ aspectRatio: "1 / 1" }}
                  width={500}
                  onError={() => setIsLoaded(true)} // Avoid stuck skeleton if image fails to load
                  onLoad={() => setIsLoaded(true)} // Removes skeleton when the image is fully loaded
                />
                <em className="text-danger pt-2">yuku mono</em>
              </div>
            </div>
            <div className="flex flex-col gap-4 text-base leading-relaxed text-default-600">
              <p className="text-center text-neutral-400 text-xs">
                Artwork realizzati da Nicolò Piazza (in arte
                <a
                  className="text-primary px-1 hover:underline"
                  href="https://www.instagram.com/torino_ink"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Torino Ink
                </a>
                ), con la direzione artistica di Andrea La Commara (Lacco).
              </p>
              <p>
                <strong className="text-danger">
                  Il progetto artistico di Lacco si basa su una dicotomia
                  fondamentale: quelli che restano e quelli che vanno.
                </strong>
                <br />
                Due movimenti che convivono e si influenzano a vicenda, come
                poli opposti dello stesso viaggio umano. Da questa dualità
                nascono i due capitoli del progetto:
                <em className="text-danger px-1">nokoru mono</em> e
                <em className="text-danger px-1">yuku mono</em>.
              </p>

              <p>
                <em className="text-danger pr-1">nokoru mono</em> (“quelli che
                restano”) è un lavoro più introspettivo e consapevole: racconta
                il mondo interiore, le emozioni che accompagnano la crescita,
                gli spazi che si muovono dentro di noi anche quando tutto sembra
                fermo. È un disco che osserva da vicino: stratificato, intimo,
                profondamente personale. Il suono si avvicina a una dimensione
                più R&B, calda, meditativa.
              </p>

              <p>
                <em className="text-danger pr-1">yuku mono</em> (“quelli che
                vanno”) guarda invece all’esterno. Non parla più di ciò che ti
                attraversa, ma di ciò che <em>succede agli altri</em>: vite
                sfiorate, storie osservate, incontri, distanze, movimenti. È un
                disco più luminoso, più acustico: racconta il mondo esterno come
                specchio, volontario o involontario, della propria crescita.
              </p>

              <p>
                Insieme, i due capitoli formano un unico messaggio:{" "}
                <em className="text-danger px-1">
                  siamo tutti unicamente uguali
                </em>
                . Cambiano i contesti, cambiano le vite, ma ogni persona
                attraversa la stessa tensione tra ciò che resta e ciò che se ne
                va. Non è un progetto autoreferenziale: è un’indagine sulla
                persona umana, sulle sue costanti e sulle sue fragilità
                condivise.
              </p>

              <p>
                L’immaginario visivo trova le sue radici negli
                <em className="text-danger px-1">Stati d’animo</em> di Umberto
                Boccioni. <br />
                <em className="text-danger pr-1">Quelli che restano</em> e{" "}
                <em className="text-danger px-1">Quelli che vanno</em> sono
                diventati due idee guida: il moto interiore e quello esteriore,
                la quiete che trattiene e lo slancio che trascina, la
                frammentazione dell’identità e la sua ricomposizione continua.
                Sono opere che non descrivono persone, ma percezioni, proprio
                come fa questo progetto.
              </p>

              <p>
                Un immaginario essenziale, unito alla profondità della scrittura
                italiana, trasforma ogni brano in una scena nitida e
                cinematografica che restituisce ciò che siamo: individui
                diversi, ma mossi dalle stesse forze.
              </p>

              <p>
                Con
                <em className="text-danger px-1">nokoru mono</em>(uscito il{" "}
                <em className="text-danger px-1">30/01/2026</em>) si apre il
                primo capitolo di un viaggio che continua, inevitabilmente, in{" "}
                <em className="text-danger px-1">yuku mono</em>.<br />
                Due prospettive, un’unica storia: quella dell’essere umano.
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* ============================ DISCOGRAPHY ============================ */}
      <section className="pt-8" id="presskit-discography">
        <div className="flex flex-row items-center justify-center py-4 md:py-4">
          <h2 className={subtitle()}>Discografia</h2>
        </div>
        <div className="flex flex-col gap-4 w-full max-w-4xl mx-auto">
          {singles
            .filter((song) => song.presaveMode === false)
            .map((song) => (
              <PressKitSongCard
                key={song.slug}
                amazonMusic={song.streamingLinks?.amazonMusic ?? ""}
                appleMusic={song.streamingLinks?.appleMusic ?? ""}
                artwork={song.artwork}
                description={song.pressKitDescription}
                spotify={song.streamingLinks?.spotify ?? ""}
                title={song.title}
                year={song.year}
                youtubeMusic={song.streamingLinks?.youtubeMusic ?? ""}
              />
            ))}
        </div>
      </section>

      {/* ============================ PHOTOS ============================ */}
      <section className="pt-8" id="presskit-photos">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Book fotografico</h2>
          </div>

          <Card
            className={`p-2 md:p-4 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <p className="text-default-500 text-sm text-center pt-4">
              Foto ufficiali utilizzabili per articoli, playlist editoriali,
              social e materiale promozionale.
            </p>

            {/* PREVIEW GRID */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-4">
              {pressKitPhotos.map((photo, i) => (
                <button
                  key={i}
                  className="block overflow-hidden rounded-lg"
                  onClick={() => setOpenIndex(i)}
                >
                  <SmartImage
                    alt={photo.alt}
                    className="rounded-lg transition-transform hover:scale-105"
                    sizes="200px"
                    src={photo.src}
                    style={{ aspectRatio: "1 / 1", objectFit: "cover" }}
                  />
                </button>
              ))}
            </div>

            {/* DOWNLOAD ZIP */}
            <div className="flex flex-col items-center p-4">
              <a download href={webAssetUrl("/presskit-files/HQ/photos.zip")}>
                <Button className="rounded-xl px-6 " variant="danger">
                  Scarica tutto
                </Button>
              </a>
              <p className="text-default-500 text-xs text-center pt-4">
                Download di tutte le foto e gli artwork in formato .zip
              </p>
            </div>
          </Card>

          {/* MODAL */}
          {openIndex !== null && (
            <PressKitPhotoModal
              isOpen
              alt={pressKitPhotos[openIndex].alt}
              downloadUrl={pressKitPhotos[openIndex].downloadUrl}
              src={pressKitPhotos[openIndex].src}
              onClose={() => setOpenIndex(null)}
            />
          )}
        </div>
      </section>

      {/* ============================ LOGO ============================ */}
      <section className="pt-8" id="presskit-logo">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Logo ufficiale</h2>
          </div>

          <Card
            className={`p-6 flex flex-col items-center gap-6 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <p className="text-default-600 text-base text-center">
              Download del logotipo ufficiale di Lacco in formato vettoriale e
              PNG per utilizzi editoriali, grafici e promozionali.
            </p>

            {/* PREVIEW */}
            <div className="w-full flex justify-center">
              <Logo className="text-default-800" size={180} />
            </div>

            {/* DOWNLOAD BUTTONS */}
            <div className="flex flex-col items-center gap-4">
              <p className="text-default-500 text-xs text-center">Download</p>
              <div className="flex flex-wrap gap-4 justify-center">
                <a download href={logoLaccoSVG}>
                  <Button className="rounded-xl px-6" variant="danger">
                    SVG
                  </Button>
                </a>
                <a download href={logoLaccoPNG}>
                  <Button className="rounded-xl px-6" variant="danger">
                    PNG
                  </Button>
                </a>
              </div>
              <p className="text-default-500 text-xs text-center">
                &quot;Lacco&quot; è un marchio registrato.
                <br />
                Tutti i diritti sono riservati.
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* ============================ CONTACTS =============================== */}
      <section className="pt-8" id="presskit-contacts">
        <div className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-center py-4 md:py-4">
            <h2 className={subtitle()}>Contatti</h2>
          </div>

          <Card
            className={`p-6 ${cardClass}`}
            style={{ animation: "fadeInUp 0.6s ease both" }}
          >
            <div className="flex flex-col gap-8">
              {/* MANAGEMENT */}
              <div>
                <h3 className={`${eyebrowClass} mb-3`}>Management</h3>
                <p className="text-default-600 text-base flex flex-wrap gap-1">
                  Per richieste stampa, interviste, booking e collaborazioni:
                  <a
                    className="text-base font-medium text-default-800 hover:text-danger transition-colors"
                    href="mailto:management@lacco.it"
                  >
                    management@lacco.it
                  </a>
                </p>
              </div>

              {/* SOCIAL LINKS */}
              <div>
                <h3 className={`${eyebrowClass} mb-3`}>
                  Social &amp; Streaming
                </h3>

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
              </div>
            </div>
          </Card>
        </div>
      </section>
    </DefaultLayout>
  );
}
