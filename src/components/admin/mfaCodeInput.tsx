import { useEffect, useRef } from "react";
import { InputOTP, REGEXP_ONLY_DIGITS } from "@heroui/react";

// Le caselle hanno di default lo stesso grigio delle card admin: bordo e sfondo
// espliciti le rendono visibili sia in tema chiaro sia scuro.
const SLOT = "size-11 border border-default-300 bg-background text-lg";

// ====== MFA CODE INPUT ====== //
// Sei caselle per il codice TOTP (3 + 3, come nelle app di autenticazione).
// Condiviso fra la verifica al login e l'attivazione della 2FA. `onComplete`
// parte appena è inserita l'ultima cifra, così non serve premere il pulsante.
export default function MfaCodeInput({
  value,
  onChange,
  onComplete,
  isDisabled,
  isInvalid,
  focusWhenReady,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  isDisabled?: boolean;
  isInvalid?: boolean;
  /** Porta il cursore sulle caselle appena sono attive (anche dopo un errore). */
  focusWhenReady?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusWhenReady && !isDisabled) inputRef.current?.focus();
  }, [focusWhenReady, isDisabled]);

  return (
    <InputOTP
      ref={inputRef}
      aria-label="Codice di verifica a 6 cifre"
      autoComplete="one-time-code"
      inputMode="numeric"
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
    >
      <InputOTP.Group>
        <InputOTP.Slot className={SLOT} index={0} />
        <InputOTP.Slot className={SLOT} index={1} />
        <InputOTP.Slot className={SLOT} index={2} />
      </InputOTP.Group>
      <InputOTP.Separator />
      <InputOTP.Group>
        <InputOTP.Slot className={SLOT} index={3} />
        <InputOTP.Slot className={SLOT} index={4} />
        <InputOTP.Slot className={SLOT} index={5} />
      </InputOTP.Group>
    </InputOTP>
  );
}
