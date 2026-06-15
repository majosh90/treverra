// Build 3.2 feature flag — origin-first two-leg "gateway side quest" search (the pivot)
// vs. the destination-first browse path (search-flights). Flipping DEFAULT_GATEWAY_SEARCH to
// false restores the browse experience with no rebuild (the search-flights path is untouched).
// Per-request override for testing: ?pivot=1 (force on) / ?pivot=0 (force off).
const DEFAULT_GATEWAY_SEARCH = true;

export function isGatewaySearchEnabled(): boolean {
  if (typeof window !== "undefined") {
    const p = new URLSearchParams(window.location.search).get("pivot");
    if (p === "1" || p === "true") return true;
    if (p === "0" || p === "false") return false;
  }
  return DEFAULT_GATEWAY_SEARCH;
}

// Accounts (user auth + saved searches) — hidden until Phases A–C land.
// Flip DEFAULT_ACCOUNTS_ENABLED to true to reveal the "Sign in / Account" nav link.
// Per-request override for QA: ?accounts=1 (force on) / ?accounts=0 (force off).
const DEFAULT_ACCOUNTS_ENABLED = false;

export function isAccountsEnabled(): boolean {
  if (typeof window !== "undefined") {
    const p = new URLSearchParams(window.location.search).get("accounts");
    if (p === "1" || p === "true") return true;
    if (p === "0" || p === "false") return false;
  }
  return DEFAULT_ACCOUNTS_ENABLED;
}
