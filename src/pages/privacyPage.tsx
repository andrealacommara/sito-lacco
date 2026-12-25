import { Helmet } from "react-helmet-async";

import DefaultLayout from "@/layouts/default";
import { isNativeApp } from "@/lib/native";
import { title } from "@/components/primitives";

export default function PrivacyPage() {
  return (
    <DefaultLayout>
      <Helmet>
        <title>Lacco | Privacy Policy</title>
        <meta
          content="Informativa sul trattamento dei dati personali raccolti tramite la newsletter di Lacco."
          name="description"
        />
        <meta content="index, follow" name="robots" />
        <link href="https://www.lacco.it/privacy" rel="canonical" />
        <link
          href="https://www.lacco.it/privacy"
          hrefLang="it"
          rel="alternate"
        />
        <link
          href="https://www.lacco.it/privacy"
          hrefLang="x-default"
          rel="alternate"
        />
        <meta content="website" property="og:type" />
        <meta content="Lacco" property="og:site_name" />
        <meta content="Lacco | Privacy Policy" property="og:title" />
        <meta
          content="Informativa sul trattamento dei dati personali raccolti tramite la newsletter di Lacco."
          property="og:description"
        />
        <meta content="https://www.lacco.it/privacy" property="og:url" />
        <meta content="https://www.lacco.it/og-image.jpg" property="og:image" />
        <meta content="Lacco — Cantante e Cantautore" property="og:image:alt" />
        <meta content="it_IT" property="og:locale" />
        <meta content="summary_large_image" name="twitter:card" />
        <meta content="Lacco | Privacy Policy" name="twitter:title" />
        <meta
          content="Informativa sul trattamento dei dati personali raccolti tramite la newsletter di Lacco."
          name="twitter:description"
        />
        <meta
          content="https://www.lacco.it/og-image.jpg"
          name="twitter:image"
        />
      </Helmet>

      <div className="flex flex-col items-center py-8 md:py-10 mx-auto w-full max-w-4xl px-4">
        <div className="w-full max-w-2xl">
          <h1 className={`${title()} text-center block mb-10`}>
            Privacy Policy
          </h1>

          <div className="flex flex-col gap-8 text-default-700 text-sm leading-relaxed">
            <Section title="Titolare del trattamento">
              <p>
                Andrea La Commara (in arte <strong>Lacco</strong>)<br />
                Email:{" "}
                <a
                  className="text-primary hover:underline"
                  href="mailto:management@lacco.it"
                >
                  management@lacco.it
                </a>
              </p>
            </Section>

            <Section title="Dati raccolti">
              <p>
                Tramite il modulo di iscrizione alla newsletter vengono
                raccolti:
              </p>
              <ul className="list-disc list-inside mt-2 flex flex-col gap-1">
                <li>Indirizzo email (obbligatorio)</li>
                <li>Nome (facoltativo)</li>
              </ul>
              <p className="mt-3">
                Tramite il modulo contatti vengono raccolti nome, indirizzo
                email e testo del messaggio.
              </p>
            </Section>

            <Section title="Finalità del trattamento">
              <p>
                I dati della newsletter sono trattati esclusivamente per
                l&apos;invio di aggiornamenti sulle uscite musicali, eventi e
                notizie relative a Lacco. I dati del modulo contatti sono usati
                solo per rispondere alla richiesta.
              </p>
            </Section>

            <Section title="Base giuridica">
              <p>
                Per la newsletter il trattamento si basa sul consenso esplicito
                dell&apos;interessato (art. 6, par. 1, lett. a del Regolamento
                UE 2016/679 — GDPR), prestato al momento dell&apos;iscrizione.
                Per il modulo contatti si basa sul legittimo interesse a
                rispondere a chi scrive (art. 6, par. 1, lett. f GDPR).
              </p>
            </Section>

            <Section title="Conservazione dei dati">
              <p>
                I dati della newsletter sono conservati fino alla revoca del
                consenso da parte dell&apos;interessato. È possibile
                disiscriversi in qualsiasi momento tramite il link presente in
                ogni email o scrivendo a{" "}
                <a
                  className="text-primary hover:underline"
                  href="mailto:management@lacco.it"
                >
                  management@lacco.it
                </a>
                . I messaggi del modulo contatti arrivano via email e sono
                conservati per il tempo necessario a gestire la richiesta.
              </p>
              <p className="mt-3">
                Per prevenire abusi, quando si inviano i moduli o si attivano le
                notifiche viene registrato temporaneamente l&apos;indirizzo IP
                (legittimo interesse, art. 6, par. 1, lett. f GDPR), cancellato
                in modo automatico entro poche ore.
              </p>
            </Section>

            <Section title="App Lacco per iOS: notifiche push">
              <p>
                Se attivi le notifiche nell&apos;app, viene salvato soltanto il
                token push del dispositivo assegnato da Apple, insieme alle
                categorie che hai scelto (uscite, pre-save, concerti, video,
                news). Il token non è collegato a nome, email o altri dati che
                ti identificano e serve solo a inviarti le notifiche richieste.
              </p>
              <p className="mt-3">
                Base giuridica è il tuo consenso (art. 6, par. 1, lett. a GDPR),
                dato attivando le notifiche. Puoi revocarlo in qualsiasi momento
                dalla scheda &quot;Impostazioni&quot; dell&apos;app o dalle
                impostazioni di iOS: disattivando tutte le categorie il token
                viene cancellato subito. Viene cancellato anche quando Apple lo
                segnala come non più valido, per esempio se disinstalli
                l&apos;app. Le notifiche sono consegnate tramite il servizio
                Apple Push Notification di <strong>Apple Inc.</strong>.
                L&apos;app non usa strumenti di tracciamento né pubblicità.
              </p>
            </Section>

            <Section title="Contenuti di terze parti">
              <p>
                Il sito e l&apos;app incorporano il player di{" "}
                <strong>Spotify</strong> e i video di <strong>YouTube</strong>{" "}
                (in modalità di privacy avanzata, caricati solo quando scegli di
                vederli). Quando questi contenuti vengono caricati, i rispettivi
                fornitori possono ricevere dati tecnici come l&apos;indirizzo IP
                e trattarli secondo le proprie informative:{" "}
                <a
                  className="text-primary hover:underline"
                  href="https://www.spotify.com/it/legal/privacy-policy/"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Spotify
                </a>{" "}
                e{" "}
                <a
                  className="text-primary hover:underline"
                  href="https://policies.google.com/privacy?hl=it"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Google
                </a>
                .
              </p>
            </Section>

            <Section title="Responsabili del trattamento">
              <p>
                I dati sono archiviati su infrastruttura fornita da{" "}
                <strong>Supabase Inc.</strong>, con server situati
                nell&apos;Unione Europea. Supabase agisce in qualità di
                responsabile del trattamento ai sensi dell&apos;art. 28 GDPR.
              </p>
              <p className="mt-3">
                Le email della newsletter e del modulo contatti sono inviate
                tramite <strong>Resend</strong>.
              </p>
            </Section>

            <Section title="Diritti dell'interessato">
              <p>
                In conformità agli artt. 15–22 del GDPR, l&apos;interessato ha
                diritto di:
              </p>
              <ul className="list-disc list-inside mt-2 flex flex-col gap-1">
                <li>Accedere ai propri dati personali</li>
                <li>Richiederne la rettifica o la cancellazione</li>
                <li>Opporsi al trattamento</li>
                <li>Richiedere la portabilità dei dati</li>
                <li>Revocare il consenso in qualsiasi momento</li>
              </ul>
              <p className="mt-3">
                Per esercitare questi diritti, scrivere a{" "}
                <a
                  className="text-primary hover:underline"
                  href="mailto:management@lacco.it"
                >
                  management@lacco.it
                </a>
                .
              </p>
            </Section>

            <Section title="Reclami">
              <p>
                L&apos;interessato ha il diritto di proporre reclamo al{" "}
                <strong>Garante per la Protezione dei Dati Personali</strong> (
                <a
                  className="text-primary hover:underline"
                  href="https://www.garanteprivacy.it"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  garanteprivacy.it
                </a>
                ).
              </p>
            </Section>

            <p className="text-xs text-default-500 pt-4 border-t border-default-200">
              Ultimo aggiornamento: dicembre 2026
            </p>

            {!isNativeApp && (
              <p className="text-xs text-default-500">
                Apple, il logo Apple, iPhone e iPad sono marchi di Apple Inc.,
                registrati negli Stati Uniti e in altri Paesi. App Store è un
                marchio di servizio di Apple Inc.
              </p>
            )}
          </div>
        </div>
      </div>
    </DefaultLayout>
  );
}

function Section({
  title: sectionTitle,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2 className="font-semibold text-foreground text-base mb-2">
        {sectionTitle}
      </h2>
      {children}
    </div>
  );
}
