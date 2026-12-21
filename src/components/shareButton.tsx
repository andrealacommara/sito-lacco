import { shareLink } from "@/lib/share";

// ========================== SHARE BUTTON (APP) ========================== //
// Tasto "Condividi" in alto a destra nelle pagine di release ed eventi, solo
// nell'app iOS (sul sito non viene montato). Icona stile SF Symbol
// "square.and.arrow.up".

type ShareButtonProps = {
  title: string;
  url: string;
};

export default function ShareButton({ title, url }: ShareButtonProps) {
  return (
    <button
      aria-label="Condividi"
      className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center w-11 h-11 rounded-full text-white/90 active:opacity-50 transition-opacity"
      type="button"
      onClick={() => void shareLink(title, url)}
    >
      <svg
        aria-hidden="true"
        fill="none"
        height={22}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.8}
        viewBox="0 0 24 24"
        width={22}
      >
        <path d="M12 3v12" />
        <path d="M8 7l4-4 4 4" />
        <path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1" />
      </svg>
    </button>
  );
}
