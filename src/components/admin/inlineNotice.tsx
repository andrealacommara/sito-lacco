import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";

export type NoticeTone = "success" | "warning" | "danger";
type Notice = { tone: NoticeTone; text: string; at: string };

// Le conferme spariscono da sole; gli errori restano fino all'azione successiva.
const SUCCESS_MS = 6000;

const TONE_CLASS: Record<NoticeTone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

// ====== INLINE NOTICE ====== //
// Esito di un'azione mostrato accanto all'elemento che l'ha generata, al posto
// dei toast. `at` è il punto della schermata: un solo messaggio alla volta.
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (notice?.tone !== "success") return undefined;
    const timer = window.setTimeout(() => setNotice(null), SUCCESS_MS);

    return () => window.clearTimeout(timer);
  }, [notice]);

  const notify = useCallback(
    (at: string, tone: NoticeTone, text: string) =>
      setNotice({ at, tone, text }),
    [],
  );
  // Con `at` toglie solo il messaggio di quel punto (es. un nuovo caricamento
  // riuscito cancella il proprio errore, non la conferma di un'altra azione).
  const clearNotice = useCallback(
    (at?: string) => setNotice((prev) => (at && prev?.at !== at ? prev : null)),
    [],
  );

  return { notice, notify, clearNotice };
}

export function InlineNotice({
  notice,
  at,
  className,
}: {
  notice: Notice | null;
  at: string;
  className?: string;
}) {
  if (notice?.at !== at) return null;

  return (
    <p
      className={clsx("text-sm", TONE_CLASS[notice.tone], className)}
      role={notice.tone === "danger" ? "alert" : "status"}
      style={{ animation: "fadeInUp 0.3s ease both" }}
    >
      {notice.text}
    </p>
  );
}
