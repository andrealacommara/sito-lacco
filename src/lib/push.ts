// ========================== PUSH NOTIFICATIONS (APP) ========================== //
// Registrazione del dispositivo per le notifiche push dell'app iOS.
//
// Flusso (guideline Apple 4.5.4 + GDPR):
// - alla prima apertura (dopo la splash) chiede una sola volta il permesso iOS:
//   se l'utente accetta si attivano tutte le categorie, se rifiuta l'app va
//   avanti normalmente; le categorie restano modificabili in Impostazioni;
// - al server va solo il token APNs + categorie (Edge Function push-register);
// - "disattiva tutto" cancella il token dal server.

import { Preferences } from "@capacitor/preferences";
import { PushNotifications } from "@capacitor/push-notifications";

import { isNativeApp } from "@/lib/native";
import { EF_BASE } from "@/lib/supabase";

// ====== Categorie ====== //
export const PUSH_TOPICS = [
  { key: "release", label: "Nuove uscite", hint: "Singoli, EP e album" },
  { key: "presave", label: "Pre-save", hint: "Quando apre un pre-save" },
  { key: "live", label: "Concerti", hint: "Nuove date e biglietti" },
  { key: "video", label: "Video", hint: "Videoclip e contenuti" },
  { key: "news", label: "News", hint: "Annunci e novità" },
] as const;

export type PushTopic = (typeof PUSH_TOPICS)[number]["key"];

export const ALL_TOPICS: PushTopic[] = PUSH_TOPICS.map((t) => t.key);

const STORE_TOPICS = "push-topics";
const STORE_TOKEN = "push-token";
const STORE_ASKED = "push-first-launch-asked";

/** Evento sulla window quando cambiano le categorie (la pagina Impostazioni si aggiorna). */
export const PUSH_TOPICS_EVENT = "push-topics-changed";

// Pausa dopo la splash, così l'avviso di sistema non si sovrappone all'animazione.
const FIRST_LAUNCH_DELAY_MS = 1200;

// Bundle costruito con `npm run app:sync:dev` (prove da Xcode) → APNs sandbox;
// TestFlight/App Store → production. Se l'indicazione è sbagliata il server se
// ne accorge al primo invio e corregge l'ambiente del token.
const APNS_ENVIRONMENT =
  import.meta.env.VITE_APP_CHANNEL === "dev" ? "sandbox" : "production";

// ====== Local state ====== //
export async function getSavedTopics(): Promise<PushTopic[]> {
  const { value } = await Preferences.get({ key: STORE_TOPICS });

  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as string[];

    return ALL_TOPICS.filter((t) => parsed.includes(t));
  } catch {
    return [];
  }
}

export async function getPermissionState() {
  if (!isNativeApp) return "denied" as const;
  const { receive } = await PushNotifications.checkPermissions();

  return receive; // "prompt" | "prompt-with-rationale" | "granted" | "denied"
}

// ====== Server sync ====== //
async function callRegister(body: Record<string, unknown>) {
  const res = await fetch(`${EF_BASE}/push-register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new Error(`push-register HTTP ${res.status}`);
}

/** Ottiene il token APNs (registrando il dispositivo) e lo restituisce. */
function obtainToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      void okHandle.then((h) => h.remove());
      void errHandle.then((h) => h.remove());
      fn();
    };
    const okHandle = PushNotifications.addListener("registration", (t) =>
      finish(() => resolve(t.value)),
    );
    const errHandle = PushNotifications.addListener("registrationError", (e) =>
      finish(() => reject(new Error(e.error))),
    );

    void PushNotifications.register();
    window.setTimeout(
      () => finish(() => reject(new Error("Timeout registrazione push"))),
      15000,
    );
  });
}

// Una richiesta alla volta e vince l'ultima: con tocchi ravvicinati le scelte
// intermedie ancora in coda si saltano, così il server finisce sullo stato giusto.
let queue: Promise<unknown> = Promise.resolve();
let latestRequest = 0;

export function setPushTopics(topics: PushTopic[]): Promise<PushTopic[]> {
  const id = ++latestRequest;
  const run = queue.then(() =>
    id === latestRequest ? applyPushTopics(topics) : topics,
  );

  queue = run.catch(() => undefined);

  return run;
}

/**
 * Salva le categorie scelte. Con almeno una categoria chiede il permesso (se
 * serve), registra il dispositivo e invia il token; con zero categorie cancella
 * il token dal server. Restituisce le categorie effettivamente attive.
 */
async function applyPushTopics(topics: PushTopic[]): Promise<PushTopic[]> {
  if (!isNativeApp) return [];

  if (topics.length === 0) {
    const { value: token } = await Preferences.get({ key: STORE_TOKEN });

    if (token) await callRegister({ action: "unregister", token });
    await Preferences.remove({ key: STORE_TOKEN });
    await Preferences.set({ key: STORE_TOPICS, value: "[]" });

    return [];
  }

  let permission = await PushNotifications.checkPermissions();

  if (permission.receive !== "granted") {
    permission = await PushNotifications.requestPermissions();
  }
  if (permission.receive !== "granted") {
    throw new Error("permission-denied");
  }

  const token = await obtainToken();

  await callRegister({
    action: "register",
    token,
    environment: APNS_ENVIRONMENT,
    topics,
  });
  await Preferences.set({ key: STORE_TOKEN, value: token });
  await Preferences.set({ key: STORE_TOPICS, value: JSON.stringify(topics) });
  window.dispatchEvent(new Event(PUSH_TOPICS_EVENT));

  return topics;
}

// ====== Startup ====== //
/**
 * All'avvio dell'app: se l'utente ha già attivato le notifiche, rinnova il token
 * (APNs può cambiarlo) e collega il tap sulla notifica alla navigazione interna.
 */
export async function initPush(navigate: (path: string) => void) {
  if (!isNativeApp) return;

  await PushNotifications.addListener(
    "pushNotificationActionPerformed",
    (action) => {
      const url = action.notification.data?.url;

      if (typeof url === "string" && url.startsWith("/")) navigate(url);
    },
  );

  if (await askOnFirstLaunch()) return;

  const topics = await getSavedTopics();

  if (topics.length === 0) return;
  if ((await getPermissionState()) !== "granted") return;

  try {
    await setPushTopics(topics);
  } catch (err) {
    console.warn("push refresh failed", err);
  }
}

/**
 * Prima apertura: chiede il permesso una sola volta. Restituisce true se ha
 * già registrato il dispositivo (niente refresh da fare in initPush).
 */
async function askOnFirstLaunch(): Promise<boolean> {
  const { value: asked } = await Preferences.get({ key: STORE_ASKED });

  if (asked) return false;
  await Preferences.set({ key: STORE_ASKED, value: "1" });

  // Utente che aveva già deciso (es. aggiornamento dell'app): non chiedere.
  if ((await getSavedTopics()).length > 0) return false;
  if ((await getPermissionState()) === "denied") return false;

  await new Promise((r) => window.setTimeout(r, FIRST_LAUNCH_DELAY_MS));

  try {
    await setPushTopics(ALL_TOPICS);

    return true;
  } catch (err) {
    // Permesso negato o rete assente: l'app resta usabile, si riattiva da Impostazioni.
    if (!(err instanceof Error && err.message === "permission-denied")) {
      console.warn("push first-launch registration failed", err);
    }

    return true;
  }
}
