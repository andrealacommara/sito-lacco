import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Chip,
  Input,
  Label,
  Spinner,
  TextField,
  toast,
} from "@heroui/react";

import { supabase } from "@/lib/supabase";

type Enrollment = { factorId: string; qrCode: string; secret: string };

// ====== MFA SETUP ====== //
// Attivazione della verifica in due passaggi (TOTP) per l'admin. Finché non
// esiste un fattore verificato basta il magic link; dopo la verifica del primo
// codice le funzioni admin-* e l'upload immagini richiedono una sessione `aal2`.
// Se il telefono va perso: dashboard Supabase → Authentication → Users →
// utente admin → rimuovere il fattore MFA, poi riattivarlo da qui.
export default function MfaSetup() {
  const [active, setActive] = useState<boolean | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();

    setActive(!!data?.totp.some((f) => f.status === "verified"));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const startEnrollment = async () => {
    setLoading(true);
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
      toast.danger("Impossibile avviare l'attivazione");

      return;
    }
    const qr = data.totp.qr_code;

    setEnrollment({
      factorId: data.id,
      qrCode: qr.startsWith("data:")
        ? qr
        : `data:image/svg+xml;utf-8,${encodeURIComponent(qr)}`,
      secret: data.totp.secret,
    });
  };

  const confirmEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment || !/^\d{6}$/.test(code)) {
      toast.danger("Inserisci il codice a 6 cifre");

      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrollment.factorId,
      code,
    });

    setLoading(false);
    setCode("");
    if (error) {
      toast.danger("Codice non valido");

      return;
    }
    setEnrollment(null);
    toast.success("Verifica in due passaggi attivata");
    await refresh();
  };

  if (active === null) return null;

  if (active) {
    return (
      <Chip color="success" size="sm" variant="soft">
        2FA attiva
      </Chip>
    );
  }

  if (!enrollment) {
    return (
      <Button
        className="rounded-xl"
        isDisabled={loading}
        size="sm"
        variant="outline"
        onPress={startEnrollment}
      >
        {loading ? <Spinner size="sm" /> : "Attiva 2FA"}
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-default-200 p-4 max-w-xs"
      onSubmit={confirmEnrollment}
    >
      <p className="text-sm">
        Scansiona il QR con un&apos;app di autenticazione (es. 1Password, Google
        Authenticator), poi inserisci il codice.
      </p>
      <img
        alt="QR code per l'app di autenticazione"
        className="size-44 self-center rounded-lg bg-white p-2"
        src={enrollment.qrCode}
      />
      <p className="text-xs text-default-500 break-all">
        Oppure inserisci a mano: <code>{enrollment.secret}</code>
      </p>
      <TextField
        className="flex flex-col gap-1.5"
        type="text"
        value={code}
        onChange={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
      >
        <Label>Codice</Label>
        <Input
          autoComplete="one-time-code"
          inputMode="numeric"
          placeholder="000000"
        />
      </TextField>
      <div className="flex gap-2">
        <Button
          className="rounded-xl flex-1"
          isDisabled={loading}
          type="submit"
          variant="danger"
        >
          {loading ? <Spinner size="sm" /> : "Conferma"}
        </Button>
        <Button
          className="rounded-xl"
          variant="ghost"
          onPress={() => setEnrollment(null)}
        >
          Annulla
        </Button>
      </div>
    </form>
  );
}
