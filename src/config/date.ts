import { fromDate, parseDateTime, toZoned } from "@internationalized/date";

// Fuso orario dei live: gli orari dei concerti sono sempre in ora italiana.
export const LIVE_TIME_ZONE = "Europe/Rome";

// Helper per costruire le date di uscita del catalogo.
// `time` è opzionale (default mezzanotte): d("2026-07-03") oppure d("2026-07-03", "18:00").
export function d(date: string, time = "00:00"): Date {
  return new Date(`${date}T${time}:00`);
}

// Data e ora di un live in ora italiana (ora legale/solare gestita da sola),
// indipendentemente dal fuso di chi esegue il codice: la build gira in UTC.
export function liveDate(date: string, time: string): Date {
  return toZoned(parseDateTime(`${date}T${time}`), LIVE_TIME_ZONE).toDate();
}

// Data ISO 8601 con offset italiano, es. "2026-07-11T21:00:00+02:00".
// Usata nei dati strutturati (startDate) letti da Google.
export function toLiveIsoString(date: Date): string {
  return fromDate(date, LIVE_TIME_ZONE).toString().split("[")[0];
}

// Orario di un live in ora italiana, es. "21:00".
export function formatLiveTime(date: Date): string {
  return date.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: LIVE_TIME_ZONE,
  });
}

// Data lunga in italiano con la prima lettera maiuscola, es. "Venerdì, 3 luglio 2026".
// Usata dal badge data (LiveEventCard, ReleaseDateBadge).
// `timeZone` va passato solo per i live; le release usano il fuso locale.
export function formatLongDate(date: Date, timeZone?: string): string {
  const s = date.toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  });

  return s.charAt(0).toUpperCase() + s.slice(1);
}
