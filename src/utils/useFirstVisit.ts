// ========================== MAIN IMPORTS ========================== //
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

// Pagine già aperte in questa sessione.
const visitedPaths = new Set<string>();

// ========================== HOOK: useFirstVisit ========================== //
// true solo la prima volta che si apre la pagina: le animazioni d'ingresso non
// ripartono quando ci si torna (swipe indietro nell'app, back del browser).
export function useFirstVisit(): boolean {
  const { pathname } = useLocation();
  const [isFirstVisit] = useState(() => !visitedPaths.has(pathname));

  useEffect(() => {
    visitedPaths.add(pathname);
  }, [pathname]);

  return isFirstVisit;
}
