// ========================== ADD TO CALENDAR (APP) ========================== //
// Apre l'editor evento di sistema di iOS già compilato con i dati del live:
// l'utente conferma e sceglie il calendario. Richiede solo l'accesso in
// scrittura (NSCalendarsWriteOnlyAccessUsageDescription), mai la lettura.

import type { LiveEvent } from "@/config/liveEvents";

import { PUBLIC_SITE_URL } from "@/lib/native";

// Durata stimata dello show, usata come fine evento.
const SHOW_DURATION_MS = 3 * 60 * 60 * 1000;

export async function addLiveToCalendar(event: LiveEvent): Promise<void> {
  const { CapacitorCalendar } = await import("@ebarooni/capacitor-calendar");
  const start = event.date.getTime();

  await CapacitorCalendar.createEventWithPrompt({
    title: `Lacco — ${event.title}`,
    location: [event.venue, event.address ?? event.city]
      .filter(Boolean)
      .join(", "),
    startDate: start,
    endDate: start + SHOW_DURATION_MS,
    url: `${PUBLIC_SITE_URL}/live/${event.slug}`,
    description: event.doorsTime
      ? `Apertura porte ${event.doorsTime}. Biglietti: ${event.ticketUrl}`
      : `Biglietti: ${event.ticketUrl}`,
  });
}
