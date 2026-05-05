import { useEffect } from "react";
import { useBlocker, type Blocker } from "react-router-dom";

/**
 * Combines react-router useBlocker (internal nav) with window beforeunload
 * (tab close / refresh) to warn the user when there are unsaved changes.
 *
 * Returns the blocker so callers can render a confirm dialog and call
 * blocker.proceed() / blocker.reset().
 */
export function useUnsavedChangesPrompt(isDirty: boolean): Blocker {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  return blocker;
}
