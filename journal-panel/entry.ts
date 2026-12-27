/** The day and time an entry gets. Malaysia has no summer time, so a fixed 8 hours holds all year. */
const MALAYSIA_MS = 8 * 60 * 60 * 1000;

export function stamp(at: number): { day: string; time: string } {
  const iso = new Date(at + MALAYSIA_MS).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-27" as "Sun 27 Dec 2026". */
export function dayName(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
