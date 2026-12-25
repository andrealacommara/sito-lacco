import { useRef, useState, useEffect, useCallback } from "react";
import { Button } from "@heroui/react";

import CardSongExposer from "@/components/cardSongExposer";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { singles } from "@/config/catalog";

// Singoli dal più recente al più vecchio (l'ultima uscita è la più importante).
const orderedSingles = [...singles].sort(
  (a, b) => b.releaseDate.getTime() - a.releaseDate.getTime(),
);

export default function SongCarousel({
  excludeSlug,
}: {
  excludeSlug?: string;
} = {}) {
  // Esclude il brano della pagina corrente (es. nella release page di un singolo
  // non ha senso riproporre il brano che si sta già guardando).
  const songs = excludeSlug
    ? orderedSingles.filter((song) => song.slug !== excludeSlug)
    : orderedSingles;

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const startSpacerRef = useRef<HTMLDivElement>(null);
  const endSpacerRef = useRef<HTMLDivElement>(null);
  const [isAtStart, setIsAtStart] = useState(true);
  const [isAtEnd, setIsAtEnd] = useState(false);

  const scroll = (direction: "left" | "right") => {
    const container = scrollContainerRef.current;

    if (!container) return;
    const card = container.querySelector(".card-song");

    if (!card) return;
    container.scrollBy({
      left:
        direction === "left"
          ? -(card as HTMLElement).offsetWidth
          : (card as HTMLElement).offsetWidth,
      behavior: "smooth",
    });
  };

  const detectCenteredCard = useCallback(() => {
    const container = scrollContainerRef.current;

    if (!container) return;
    const cards = container.querySelectorAll(".card-song");

    if (cards.length === 0) return;
    const containerCenter =
      container.getBoundingClientRect().left +
      container.getBoundingClientRect().width / 2;
    let closestIndex = 0;
    let closestDistance = Infinity;

    cards.forEach((card, index) => {
      const rect = card.getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - containerCenter);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });
    setIsAtStart(closestIndex === 0);
    setIsAtEnd(closestIndex === cards.length - 1);
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const startSpacer = startSpacerRef.current;
    const endSpacer = endSpacerRef.current;

    if (!container || !startSpacer || !endSpacer) return;

    let rafId: number | null = null;

    const updateLayout = () => {
      const card = container.querySelector(".card-song") as HTMLElement;

      if (!card) return;
      const padding = Math.max(
        0,
        (container.getBoundingClientRect().width - card.offsetWidth) / 2,
      );

      startSpacer.style.minWidth = `${padding}px`;
      endSpacer.style.minWidth = `${padding}px`;
    };

    updateLayout();
    requestAnimationFrame(() =>
      container.scrollTo({ left: 0, behavior: "auto" }),
    );

    const handleScroll = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(detectCenteredCard);
    };

    detectCenteredCard();
    container.addEventListener("scroll", handleScroll, { passive: true });
    container.addEventListener("scrollend", detectCenteredCard);
    window.addEventListener("resize", () => {
      updateLayout();
      detectCenteredCard();
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      container.removeEventListener("scroll", handleScroll);
      container.removeEventListener("scrollend", detectCenteredCard);
    };
  }, [detectCenteredCard]);

  return (
    <div className="flex items-center justify-center gap-2 md:gap-4 -mx-6 w-auto md:mx-0 md:w-full">
      <div className="flex flex-row items-center gap-4 max-w-full max-h-fit">
        <Button
          isIconOnly
          aria-label="Scorri a sinistra"
          className={`group hidden md:flex rounded-full bg-white/90 border border-default-200 shadow-lg shadow-black/5 backdrop-blur-md transition-all duration-300 hover:bg-danger hover:border-danger hover:shadow-xl hover:shadow-danger/25 hover:scale-110 active:scale-95 ${
            isAtStart ? "opacity-0 pointer-events-none scale-75" : "opacity-100"
          }`}
          variant="tertiary"
          onPress={() => scroll("left")}
        >
          <ChevronLeftIcon className="h-6 w-6 text-neutral-600 transition-colors duration-300 group-hover:text-white" />
        </Button>

        <div
          ref={scrollContainerRef}
          className="flex py-6 overflow-x-auto overflow-y-visible snap-x snap-mandatory scroll-smooth scrollbar-hide cursor-grab active:cursor-grabbing max-w-full touch-pan-x touch-pan-y"
        >
          <div ref={startSpacerRef} className="shrink-0" />
          {songs.map((song) => (
            <div
              key={song.slug}
              className="card-song shrink-0 snap-center px-2 w-[min(280px,80vw)] transition-transform hover:scale-105 active:scale-95"
            >
              <CardSongExposer
                artworkAlt={song.alt}
                artworkSrc={song.artwork}
                hyperfollowUrl={song.streamingLinks?.hyperfollow}
                kind={song.kind}
                preSaveMode={song.presaveMode}
                releaseDate={song.releaseDate}
                songAmazonMusicLink={song.streamingLinks?.amazonMusic ?? ""}
                songAppleMusicLink={song.streamingLinks?.appleMusic ?? ""}
                songDescription={song.description}
                songSpotifyLink={song.streamingLinks?.spotify ?? ""}
                songTitle={song.title}
                songYouTubeMusicLink={song.streamingLinks?.youtubeMusic ?? ""}
                year={song.year}
              />
            </div>
          ))}
          <div ref={endSpacerRef} className="shrink-0" />
        </div>

        <Button
          isIconOnly
          aria-label="Scorri a destra"
          className={`group hidden md:flex rounded-full bg-white/90 border border-default-200 shadow-lg shadow-black/5 backdrop-blur-md transition-all duration-300 hover:bg-danger hover:border-danger hover:shadow-xl hover:shadow-danger/25 hover:scale-110 active:scale-95 ${
            isAtEnd ? "opacity-0 pointer-events-none scale-75" : "opacity-100"
          }`}
          variant="tertiary"
          onPress={() => scroll("right")}
        >
          <ChevronRightIcon className="h-6 w-6 text-neutral-600 transition-colors duration-300 group-hover:text-white" />
        </Button>
      </div>
    </div>
  );
}
