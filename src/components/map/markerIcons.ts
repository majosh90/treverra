import L from "leaflet";
import type { PriceTier } from "./priceTiers";

/**
 * Tier → tailwind-ish HSL colors. Inline for divIcon HTML (no Tailwind JIT here).
 *   low  = green  (cheap)
 *   mid  = amber  (middle)
 *   high = red    (expensive)
 */
const TIER_BG: Record<PriceTier, string> = {
  low: "hsl(142 71% 38%)",
  mid: "hsl(38 92% 45%)",
  high: "hsl(0 72% 48%)",
};

const PILL_BASE =
  "min-width:56px;height:28px;padding:0 8px;display:inline-flex;align-items:center;justify-content:center;" +
  "border-radius:9999px;font:600 12px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
  "color:#fff;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.35);border:1px solid rgba(0,0,0,0.15);";

export function originPillIcon(tier: PriceTier, price: number): L.DivIcon {
  const html = `<div style="${PILL_BASE}background:${TIER_BG[tier]};">$${price}</div>`;
  return L.divIcon({
    html,
    className: "treverra-origin-marker",
    iconSize: [56, 28],
    iconAnchor: [28, 14],
  });
}

const DEST_STYLE =
  "width:32px;height:32px;border-radius:9999px;display:flex;align-items:center;justify-content:center;" +
  "background:hsl(222.2 47.4% 11.2%);color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);" +
  "font:700 14px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;";

export function destinationIcon(): L.DivIcon {
  const html = `<div style="${DEST_STYLE}">★</div>`;
  return L.divIcon({
    html,
    className: "treverra-destination-marker",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

/**
 * Cluster bubble: uniform neutral dark gray (NOT tinted by min tier).
 * Shows "$min · N" so users get both count and a price floor at a glance.
 */
export function clusterIconFactory(minPrice: number, count: number): L.DivIcon {
  const size = count >= 100 ? 52 : count >= 10 ? 46 : 40;
  const html =
    `<div style="width:${size}px;height:${size}px;border-radius:9999px;` +
    `display:flex;flex-direction:column;align-items:center;justify-content:center;` +
    `background:hsl(222 14% 22%);color:#fff;border:2px solid #fff;` +
    `box-shadow:0 2px 6px rgba(0,0,0,0.4);` +
    `font:600 11px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">` +
    `<span>$${minPrice}</span><span style="opacity:0.85;font-size:10px;margin-top:2px;">${count}</span>` +
    `</div>`;
  return L.divIcon({
    html,
    className: "treverra-cluster-marker",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
