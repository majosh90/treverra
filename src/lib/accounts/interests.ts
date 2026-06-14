// Travel-interest personas (Phase B) — feeds the future gateway recommendation engine.
// Values are stored in public.user_travel_interests.interest.
export interface TravelInterest {
  value: string;
  label: string;
}

export const TRAVEL_INTERESTS: TravelInterest[] = [
  { value: "outdoor", label: "Outdoor & nature" },
  { value: "wine", label: "Wine & vineyards" },
  { value: "history", label: "History & heritage" },
  { value: "art", label: "Art & museums" },
  { value: "culinary", label: "Food & culinary" },
  { value: "cultural", label: "Culture & local life" },
  { value: "architecture", label: "Architecture & design" },
  { value: "nightlife", label: "Nightlife & music" },
  { value: "beaches", label: "Beaches & coast" },
  { value: "adventure", label: "Adventure & sport" },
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
