// ========================== MAIN IMPORTS ========================== //
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

import { isNativeApp } from "@/lib/native";

// ========================== HOOK: useScrollPosition ========================== //
// Web: ogni cambio pagina parte dall'alto. App iOS: tornando indietro si ritrova
// il punto in cui si era, impostato prima del primo fotogramma. Il ripristino di
// WebKit arriva dopo il disegno e fa vedere la pagina che salta dall'alto.
export function useScrollPosition() {
  const { key, pathname } = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const currentKey = useRef(key);

  useEffect(() => {
    if (!isNativeApp) return;

    window.history.scrollRestoration = "manual";
    const save = () =>
      positions.current.set(currentKey.current, window.scrollY);

    window.addEventListener("scroll", save, { passive: true });

    return () => window.removeEventListener("scroll", save);
  }, []);

  useLayoutEffect(() => {
    if (!isNativeApp) return;

    currentKey.current = key;
    window.scrollTo(
      0,
      navigationType === "POP" ? (positions.current.get(key) ?? 0) : 0,
    );
  }, [key, navigationType]);

  useEffect(() => {
    if (!isNativeApp) window.scrollTo(0, 0);
  }, [pathname]);
}
