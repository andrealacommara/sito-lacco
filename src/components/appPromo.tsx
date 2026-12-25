// ========================== MAIN IMPORTS ========================== //
import { Card } from "@heroui/react";

import appIconLight from "@/assets/icons/app-icon-light.png";
import AppStoreBadge from "@/components/appStoreBadge";
import { subtitle } from "@/components/primitives";

// ========================== APP PROMO ========================== //
// Blocco della home che presenta l'app iOS. Va mostrato solo sul sito.

export default function AppPromo() {
  return (
    <section>
      <div className="flex flex-row items-center justify-center py-4">
        <h2 className={subtitle()}>Porta Lacco con te</h2>
      </div>

      <Card className="mx-auto flex w-full max-w-4xl flex-col items-center gap-5 p-6 text-center md:flex-row md:gap-6 md:text-left">
        {/* Icona a contrasto col tema: scura su chiaro, chiara su scuro */}
        <img
          alt=""
          className="dark:hidden size-20 shrink-0 rounded-[22.5%] ring-1 ring-default-200"
          height={80}
          loading="lazy"
          src="/android-chrome-192x192.png"
          width={80}
        />
        <img
          alt=""
          className="hidden dark:block size-20 shrink-0 rounded-[22.5%] ring-1 ring-default-200"
          height={80}
          loading="lazy"
          src={appIconLight}
          width={80}
        />

        <div className="flex flex-col gap-1 md:flex-1">
          <p className="text-lg font-semibold text-foreground">
            L&apos;app di Lacco
          </p>
          <p className="text-sm leading-relaxed text-balance text-default-500">
            Musica, live e una notifica quando esce qualcosa di nuovo. Gratis,
            per iPhone e iPad.
          </p>
        </div>

        <AppStoreBadge />
      </Card>
    </section>
  );
}
