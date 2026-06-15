import {
  Mountain, Wine, Landmark, Palette, Utensils, Users, Building2, Music,
  Waves, Compass, PartyPopper, ShoppingBag, Flower2, Camera, Car,
  type LucideIcon,
} from "lucide-react";

// Travel-interest personas (Phase B) — feeds the future gateway recommendation engine.
// Stored in public.user_travel_interests.interest (the `value`).
export interface TravelInterest {
  value: string;
  label: string;
  Icon: LucideIcon;
}

export const TRAVEL_INTERESTS: TravelInterest[] = [
  { value: "outdoor", label: "Outdoor & nature", Icon: Mountain },
  { value: "wine", label: "Wine & vineyards", Icon: Wine },
  { value: "history", label: "History & heritage", Icon: Landmark },
  { value: "art", label: "Art & museums", Icon: Palette },
  { value: "culinary", label: "Food & culinary", Icon: Utensils },
  { value: "cultural", label: "Culture & local life", Icon: Users },
  { value: "architecture", label: "Architecture & design", Icon: Building2 },
  { value: "nightlife", label: "Nightlife & music", Icon: Music },
  { value: "beaches", label: "Beaches & coast", Icon: Waves },
  { value: "adventure", label: "Adventure & sport", Icon: Compass },
  { value: "festivals", label: "Festivals & events", Icon: PartyPopper },
  { value: "markets", label: "Markets & shopping", Icon: ShoppingBag },
  { value: "wellness", label: "Wellness & spa", Icon: Flower2 },
  { value: "photography", label: "Photography", Icon: Camera },
  { value: "roadtrips", label: "Road trips & scenic drives", Icon: Car },
];

export const MONTHS: { value: number; label: string; short: string }[] = [
  { value: 1, label: "January", short: "Jan" },
  { value: 2, label: "February", short: "Feb" },
  { value: 3, label: "March", short: "Mar" },
  { value: 4, label: "April", short: "Apr" },
  { value: 5, label: "May", short: "May" },
  { value: 6, label: "June", short: "Jun" },
  { value: 7, label: "July", short: "Jul" },
  { value: 8, label: "August", short: "Aug" },
  { value: 9, label: "September", short: "Sep" },
  { value: 10, label: "October", short: "Oct" },
  { value: 11, label: "November", short: "Nov" },
  { value: 12, label: "December", short: "Dec" },
];

export const HOME_AIRPORT_KEY = "treverra:home_airport";

export function monthShort(n: number): string {
  return MONTHS.find((m) => m.value === n)?.short ?? String(n);
}
