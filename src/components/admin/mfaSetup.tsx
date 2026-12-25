import { useEffect, useState } from "react";
import {
  Button,
  Chip,
  ModalBackdrop,
  ModalBody,
  ModalContainer,
  ModalDialog,
  ModalFooter,
  ModalHeader,
  ModalHeading,
  Spinner,
} from "@heroui/react";

import ShieldIcon from "@/assets/icons/shield.svg?react";
import { InlineNotice, useNotice } from "@/components/admin/inlineNotice";
import MfaCodeInput from "@/components/admin/mfaCodeInput";
import { supabase } from "@/lib/supabase";

type Enrollment = { factorId: string; qrCode: string; secret: string };

// ====== MFA SETUP ====== //
// Stato e attivazione della verifica in due passaggi (TOTP) nella barra in alto
// della dashboard. Finché non esiste un fattore verificato basta il magic link;
// dopo la verifica del primo codice le funzioni admin-* e l'upload immagini
// richiedono una sessione `aal2`.
// Se il telefono va perso: dashboard Supabase → Authentication → Users →
// utente admin → rimuovere il fattore MFA, poi riattivarlo da qui.
export default function MfaSetup() {
  const [active, setActive] = useState<boolean | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);

  const { notice, notify, clearNotice } = useNotice();

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      setActive(!!data?.totp.some((f) => f.status === "verified"));
    });
  }, []);

  const close = () => {
    setEnrollment(null);
    setCode("");
    setInvalid(false);
    clearNotice();
  };

  const startEnrollment = async () => {
    setLoading(true);
    clearNotice();
    // Un enroll interrotto lascia un fattore `unverified`: va rimosso, altrimenti
    // il nuovo enroll fallisce per friendly name duplicato.
    const { data: factors } = await supabase.auth.mfa.listFactors();

    for (const f of factors?.all ?? []) {
      if (f.status === "unverified") {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "lacco-admin",
    });

    setLoading(false);
    if (error || !data) {
      notify("start", "danger", "Impossibile avviare l'attivazione");

      return;
    }
    // supabase-js antepone `data:image/svg+xml;utf-8,` all'SVG senza codificarlo:
    // un `#` nell'SVG troncherebbe l'URL, quindi lo ricodifichiamo sempre.
    const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;[^,]*,/, "");

    setEnrollment({
      factorId: data.id,
      qrCode: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      secret: data.totp.secret,
    });
  };

  const confirmEnrollment = async (value: string) => {
    if (!enrollment || !/^\d{6}$/.test(value) || loading) return;
    setLoading(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrollment.factorId,
      code: value,
    });

    setLoading(false);
    if (error) {
      setCode("");
      setInvalid(true);

      return;
    }
    close();
    // L'etichetta "2FA attiva" al posto del pulsante fa da conferma.
    setActive(true);
  };

  const copySecret = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      notify("copy", "success", "Chiave copiata");
    } catch {
      notify("copy", "danger", "Copia non riuscita, selezionala a mano");
    }
  };

  if (active === null) return null;

  if (active) {
    return (
      <Chip
        className="h-8 gap-1.5 rounded-xl px-3"
        color="success"
        size="sm"
        variant="soft"
      >
        <ShieldIcon aria-hidden className="size-4" />
        2FA attiva
      </Chip>
    );
  }

  return (
    <>
      <InlineNotice at="start" notice={notice} />
      <Button
        className="rounded-xl gap-1.5"
        isDisabled={loading}
        size="sm"
        variant="outline"
        onPress={startEnrollment}
      >
        {loading && !enrollment ? (
          <Spinner size="sm" />
        ) : (
          <>
            <ShieldIcon aria-hidden className="size-4" />
            Attiva 2FA
          </>
        )}
      </Button>

      <ModalBackdrop
        isDismissable={!loading}
        isOpen={!!enrollment}
        variant="blur"
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <ModalContainer placement="center" size="sm">
          <ModalDialog className="rounded-3xl">
            <ModalHeader className="flex flex-col items-center gap-3 pt-2 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-danger/10 text-danger">
                <ShieldIcon aria-hidden className="size-6" />
              </span>
              <ModalHeading className="text-lg font-semibold">
                Attiva la verifica in due passaggi
              </ModalHeading>
            </ModalHeader>

            {enrollment && (
              <ModalBody className="flex flex-col items-center gap-5 text-center">
                <div className="flex flex-col items-center gap-3">
                  <p className="text-sm text-default-500">
                    <span className="font-semibold text-foreground">1.</span>{" "}
                    Scansiona il QR con un&apos;app di autenticazione (es.
                    1Password, Google Authenticator).
                  </p>
                  <img
                    alt="QR code per l'app di autenticazione"
                    className="size-44 rounded-2xl bg-white p-3"
                    src={enrollment.qrCode}
                  />
                  <button
                    className="max-w-full rounded-lg bg-default-100 px-3 py-1.5 font-mono text-xs tracking-wider text-default-600 transition-colors hover:bg-default-200 break-all"
                    title="Copia la chiave"
                    type="button"
                    onClick={copySecret}
                  >
                    {enrollment.secret}
                  </button>
                  <InlineNotice at="copy" className="text-xs" notice={notice} />
                  <p className="text-xs text-default-400">
                    Non riesci a scansionare? Tocca la chiave per copiarla e
                    inseriscila a mano.
                  </p>
                </div>

                <div className="flex flex-col items-center gap-3">
                  <p className="text-sm text-default-500">
                    <span className="font-semibold text-foreground">2.</span>{" "}
                    Inserisci il codice che compare nell&apos;app.
                  </p>
                  <MfaCodeInput
                    isDisabled={loading}
                    isInvalid={invalid}
                    value={code}
                    onChange={(v) => {
                      setCode(v);
                      setInvalid(false);
                    }}
                    onComplete={confirmEnrollment}
                  />
                  {invalid && (
                    <p className="text-sm text-danger" role="alert">
                      Codice non valido, riprova
                    </p>
                  )}
                </div>
              </ModalBody>
            )}

            <ModalFooter className="flex gap-2">
              <Button
                className="flex-1 rounded-xl"
                isDisabled={loading}
                variant="ghost"
                onPress={close}
              >
                Annulla
              </Button>
              <Button
                className="flex-1 rounded-xl"
                isDisabled={loading || code.length !== 6}
                variant="danger"
                onPress={() => confirmEnrollment(code)}
              >
                {loading ? <Spinner size="sm" /> : "Conferma"}
              </Button>
            </ModalFooter>
          </ModalDialog>
        </ModalContainer>
      </ModalBackdrop>
    </>
  );
}
