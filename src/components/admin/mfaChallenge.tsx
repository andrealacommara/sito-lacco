import { useEffect, useState } from "react";
import { Button, Input, Label, Spinner, TextField, toast } from "@heroui/react";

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
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      const factor = data?.totp.find((f) => f.status === "verified");

      setFactorId(factor?.id ?? null);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factorId || !/^\d{6}$/.test(code)) {
      toast.danger("Inserisci il codice a 6 cifre");

      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });

    setLoading(false);
    if (error) {
      setCode("");
      toast.danger("Codice non valido");
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[70vh]">
      <form
        className="flex flex-col items-center gap-4 w-full max-w-xs text-center"
        onSubmit={handleSubmit}
      >
        <h1 className="text-xl font-semibold">Verifica in due passaggi</h1>
        <p className="text-default-500 text-sm">
          Inserisci il codice generato dalla tua app di autenticazione.
        </p>
        <TextField
          autoFocus
          className="w-full flex flex-col gap-1.5"
          type="text"
          value={code}
          onChange={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
        >
          <Label>Codice</Label>
          <Input
            autoComplete="one-time-code"
            className="text-center tracking-[0.5em]"
            inputMode="numeric"
            placeholder="000000"
          />
        </TextField>
        <Button
          className="rounded-xl w-full"
          isDisabled={loading || !factorId}
          type="submit"
          variant="danger"
        >
          {loading ? <Spinner size="sm" /> : "Verifica"}
        </Button>
        <Button
          className="rounded-xl"
          size="sm"
          variant="ghost"
          onPress={() => supabase.auth.signOut()}
        >
          Esci
        </Button>
      </form>
    </div>
  );
}
