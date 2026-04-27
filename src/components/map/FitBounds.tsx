import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

interface FitBoundsProps {
  points: Array<[number, number]>;
}

/**
 * Fits the map to all provided points whenever the set changes.
 * - 0 points: no-op (parent should not render the map without a destination).
 * - 1 point: center on it at zoom 5.
 * - 2+ points: fitBounds with padding.
 */
export function FitBounds({ points }: FitBoundsProps) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 5, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => L.latLng(p[0], p[1])));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 8, animate: false });
  }, [map, points]);

  return null;
}
