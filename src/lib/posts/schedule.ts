// Scheduling time helpers. All scheduling wall-clock is Argentina time
// (America/Argentina/Buenos_Aires), which is UTC-3 year-round with no DST — so
// we can use a fixed offset to build instants and Intl for display, avoiding a
// date-fns-tz dependency.

export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires";
const AR_OFFSET = "-03:00";

/** Half-hour time options (:00 / :30) across 24h, as "HH:MM" strings. */
export const HALF_HOUR_OPTIONS: { value: string; label: string }[] = (() => {
  const out: { value: string; label: string }[] = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      const v = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      out.push({ value: v, label: v });
    }
  }
  return out;
})();

/** Combine a calendar day (local-midnight Date from the picker) + "HH:MM" AR
 *  wall time into a UTC ISO instant for storage in `published_at`. */
export function arWallTimeToUtcIso(day: Date, time: string): string {
  const y = day.getFullYear();
  const mo = String(day.getMonth() + 1).padStart(2, "0");
  const d = String(day.getDate()).padStart(2, "0");
  const [hh, mm] = time.split(":");
  return new Date(`${y}-${mo}-${d}T${hh}:${mm}:00${AR_OFFSET}`).toISOString();
}

const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: AR_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Human display of a stored UTC instant in AR wall time, e.g. "8 Jun 2026, 14:30 ART". */
export function formatArDateTime(iso: string): string {
  return `${dateTimeFmt.format(new Date(iso))} ART`;
}

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" for the AR calendar day an instant falls on. */
export function arDayKey(iso: string): string {
  return dayKeyFmt.format(new Date(iso));
}

/** "YYYY-MM-DD" for a local-midnight calendar Date (from the day picker). */
export function localDayKey(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(
    day.getDate(),
  ).padStart(2, "0")}`;
}

/** A local Date at noon for a "YYYY-MM-DD" key — stable for day-picker markers. */
export function dayKeyToLocalDate(key: string): Date {
  return new Date(`${key}T12:00:00`);
}

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Derive picker defaults from an existing instant (used when rescheduling).
 *  Snaps the time down to the nearest half-hour mark. */
export function partsFromIso(iso: string): { day: Date; time: string } {
  const parts = partsFmt.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const key = `${get("year")}-${get("month")}-${get("day")}`;
  let hh = get("hour");
  if (hh === "24") hh = "00";
  const min = Number(get("minute")) >= 30 ? "30" : "00";
  return { day: dayKeyToLocalDate(key), time: `${hh}:${min}` };
}
