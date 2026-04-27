import { useCallback, useEffect, useState } from "react";

export type ResultsView = "list" | "map";

const STORAGE_KEY = "treverra_results_view";

function readInitial(): ResultsView {
  if (typeof window === "undefined") return "list";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "list" || raw === "map") return raw;
  } catch {
    // ignore
  }
  return "list";
}

export function useResultsView(): [ResultsView, (v: ResultsView) => void] {
  const [view, setViewState] = useState<ResultsView>(readInitial);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, view);
    } catch {
      // ignore
    }
  }, [view]);

  const setView = useCallback((v: ResultsView) => setViewState(v), []);

  return [view, setView];
}
