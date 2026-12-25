import { useEffect, useState } from "react";
import { Button, Spinner } from "@heroui/react";

import ShieldIcon from "@/assets/icons/shield.svg?react";
import MfaCodeInput from "@/components/admin/mfaCodeInput";
import { supabase } from "@/lib/supabase";

// ====== MFA CHALLENGE ====== //
// Secondo passaggio del login: dopo il magic link la sessione è `aal1`; se
// l'admin ha un fattore TOTP verificato, le funzioni admin-* rispondono solo a
// una sessione `aal2`. Qui si chiede il codice dell'app di autenticazione e si
// promuove la sessione. Il cambio di vista lo fa `onAuthStateChange`
// (evento MFA_CHALLENGE_VERIFIED) nella pagina admin.
export default function MfaChallenge() {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      const factor = data?.totp.find((f) => f.status === "verified");

      setFactorId(factor?.id ?? null);
    });
  }, []);

  const verify = async (value: string) => {
    if (!factorId || !/^\d{6}$/.test(value) || loading) return;
    setLoading(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: value,
    });

    setLoading(false);
    if (error) {
      setCode("");
      setInvalid(true);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[70vh] px-4">
      <form
        className="flex w-full max-w-sm flex-col items-center gap-6 rounded-3xl border border-default-200 bg-default-50 px-6 py-8 text-center sm:px-8"
        onSubmit={(e) => {
          e.preventDefault();
          verify(code);
        }}
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-danger/10 text-danger">
          <ShieldIcon aria-hidden className="size-6" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-semibold">Verifica in due passaggi</h1>
          <p className="text-sm text-default-500">
            Inserisci il codice a 6 cifre della tua app di autenticazione.
          </p>
        </div>
        <MfaCodeInput
          focusWhenReady
          isDisabled={loading || !factorId}
          isInvalid={invalid}
          value={code}
          onChange={(v) => {
            setCode(v);
            setInvalid(false);
          }}
          onComplete={verify}
        />
        {invalid && (
          <p className="text-sm text-danger" role="alert">
            Codice non valido, riprova
          </p>
        )}
        <div className="flex w-full flex-col gap-2">
          <Button
            className="w-full rounded-xl"
            isDisabled={loading || !factorId || code.length !== 6}
            type="submit"
            variant="danger"
          >
            {loading ? <Spinner size="sm" /> : "Verifica"}
          </Button>
          <Button
            className="w-full rounded-xl"
            size="sm"
            variant="ghost"
            onPress={() => supabase.auth.signOut()}
          >
            Esci
          </Button>
        </div>
      </form>
    </div>
  );
}
