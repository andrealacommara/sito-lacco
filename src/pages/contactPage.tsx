// ========================== MAIN IMPORTS ========================== //
// Essential libraries and components for the contact form, state management, and layout

import { useEffect, useState } from "react"; // React hooks for local state management
import { Helmet } from "react-helmet-async"; // SEO and meta tags
import {
  Form,
  TextField,
  Label,
  Input,
  TextArea,
  Button,
  Spinner,
} from "@heroui/react"; // HeroUI v3 components

import DefaultLayout from "@/layouts/default"; // Main site layout (Navbar + Footer)
import { title } from "@/components/primitives"; // Predefined typography style for page titles

// ========================== CONTACT PAGE COMPONENT ========================== //
// Manages the contact form, sending messages via the send-contact-email Edge Function, and user feedback

// Stato dell'invio, mostrato al posto del pulsante o subito sotto (niente toast).
type SendStatus = "idle" | "sending" | "sent";

const SENT_MESSAGE_MS = 6000;

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });

  const [status, setStatus] = useState<SendStatus>("idle");
  const [error, setError] = useState("");
  const MIN_MESSAGE_LENGTH = 10;

  // Dopo qualche secondo la conferma lascia di nuovo il posto al pulsante.
  useEffect(() => {
    if (status !== "sent") return undefined;
    const timer = window.setTimeout(() => setStatus("idle"), SENT_MESSAGE_MS);

    return () => window.clearTimeout(timer);
  }, [status]);

  // ========================== SEND EMAIL FUNCTION ========================== //
  const sendEmail = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status !== "idle") return;
    setError("");

    const trimmedName = formData.name.trim();
    const trimmedEmail = formData.email.trim();
    const trimmedMessage = formData.message.trim();

    if (!trimmedName) {
      setError("Inserisci il tuo nome prima di inviare.");

      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Inserisci un indirizzo email valido.");

      return;
    }

    if (trimmedMessage.length < MIN_MESSAGE_LENGTH) {
      setError("Scrivi almeno un paio di frasi prima di inviare.");

      return;
    }
    setStatus("sending");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-contact-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            email: trimmedEmail,
            message: trimmedMessage,
          }),
        },
      );

      if (!res.ok) throw new Error(await res.text());

      setFormData({ name: "", email: "", message: "" });
      setStatus("sent");
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("error: ", err);
      }
      // I campi restano compilati: si può riprovare senza riscrivere nulla.
      setError("Invio non riuscito. Il testo è ancora qui: riprova tra poco.");
      setStatus("idle");
    }
  };

  // ========================== RENDER COMPONENT ========================== //
  return (
    <DefaultLayout>
      <Helmet>
        <title>Lacco | Contatti</title>
        <meta
          content="Scrivimi per collaborazioni, booking live o informazioni. Lacco è un cantante e cantautore italiano di R&B e Hip-Hop."
          name="description"
        />
        <meta content="index, follow" name="robots" />
        <link href="https://www.lacco.it/contatti" rel="canonical" />
        <link
          href="https://www.lacco.it/contatti"
          hrefLang="it"
          rel="alternate"
        />
        <link
          href="https://www.lacco.it/contatti"
          hrefLang="x-default"
          rel="alternate"
        />
        <meta content="website" property="og:type" />
        <meta content="Lacco" property="og:site_name" />
        <meta content="Lacco | Contatti" property="og:title" />
        <meta
          content="Scrivimi per collaborazioni, booking live o informazioni. Lacco è un cantante e cantautore italiano di R&B e Hip-Hop."
          property="og:description"
        />
        <meta content="https://www.lacco.it/contatti" property="og:url" />
        <meta content="https://www.lacco.it/og-image.jpg" property="og:image" />
        <meta content="Lacco — Cantante e Cantautore" property="og:image:alt" />
        <meta content="it_IT" property="og:locale" />
        <meta content="summary_large_image" name="twitter:card" />
        <meta content="Lacco | Contatti" name="twitter:title" />
        <meta
          content="Scrivimi per collaborazioni, booking live o informazioni."
          name="twitter:description"
        />
        <meta
          content="https://www.lacco.it/og-image.jpg"
          name="twitter:image"
        />
      </Helmet>

      <div className="flex flex-col items-center justify-center gap-4 py-8 md:py-10 mx-auto w-full max-w-4xl">
        <div className="w-full max-w-3xl mx-auto text-center">
          <h1 className={title()}>Contatti</h1>

          <Form
            className="w-full space-y-6 justify-around"
            // "aria": con la validazione nativa un campo vuoto blocca l'invio senza
            // alcun messaggio; così decide sendEmail, che lo scrive sotto il pulsante.
            validationBehavior="aria"
            onSubmit={sendEmail}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8 w-full">
              <TextField
                isRequired
                className="flex flex-col gap-1.5"
                name="name"
                type="text"
                value={formData.name}
                onChange={(value) => setFormData({ ...formData, name: value })}
              >
                <Label>Nome</Label>
                <Input placeholder="Inserisci il tuo nome" />
              </TextField>
              <TextField
                isRequired
                className="flex flex-col gap-1.5"
                name="email"
                type="email"
                value={formData.email}
                onChange={(value) => setFormData({ ...formData, email: value })}
              >
                <Label>Email</Label>
                <Input placeholder="Inserisci la tua email" />
              </TextField>
            </div>

            <TextField
              isRequired
              className="flex flex-col gap-1.5"
              value={formData.message}
              onChange={(value) => setFormData({ ...formData, message: value })}
            >
              <Label>Messaggio</Label>
              <TextArea placeholder="Inserisci il tuo messaggio qui" rows={5} />
            </TextField>

            {/* Altezza minima fissa: il cambio pulsante/conferma non sposta la pagina */}
            <div className="flex min-h-14 w-full flex-col items-center justify-center gap-3">
              {status !== "sent" && (
                <Button
                  className="rounded-xl w-full sm:w-auto sm:min-w-32"
                  isPending={status === "sending"}
                  type="submit"
                  variant="danger"
                >
                  {status === "sending" ? (
                    <>
                      <Spinner color="current" size="sm" />
                      Invio in corso…
                    </>
                  ) : (
                    "Invia"
                  )}
                </Button>
              )}
              <div role="status">
                {status === "sent" && (
                  <div style={{ animation: "fadeInUp 0.4s ease both" }}>
                    <p className="font-display text-xl font-semibold text-danger">
                      Messaggio inviato
                    </p>
                    <p className="text-sm text-default-600">
                      Grazie per avermi scritto, ti rispondo appena posso.
                    </p>
                  </div>
                )}
              </div>
              <p className="text-sm text-danger empty:hidden" role="alert">
                {error}
              </p>
            </div>
          </Form>
        </div>
      </div>
    </DefaultLayout>
  );
}
