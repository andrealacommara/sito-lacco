// ========================== MAIN IMPORTS ========================== //
import clsx from "clsx";

import badge from "@/assets/icons/app-store-badge-it.svg";
import { APP_STORE_URL } from "@/config/site";

// ========================== APP STORE BADGE ========================== //
// Badge ufficiale Apple in italiano. Linee guida: artwork non modificabile,
// altezza minima 40px, spazio libero attorno pari a 1/4 dell'altezza, un solo
// badge per pagina.

export default function AppStoreBadge({ className }: { className?: string }) {
  return (
    <a
      className={clsx("inline-block shrink-0", className)}
      href={APP_STORE_URL}
      rel="noopener noreferrer"
      target="_blank"
    >
      <img alt="Scarica su App Store" className="h-11 w-auto" src={badge} />
    </a>
  );
}
