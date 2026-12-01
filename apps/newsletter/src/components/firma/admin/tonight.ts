/**
 * F11 — pure helpers for the "STASERA · N dentro" pill. The day is the
 * calendar day in Rome, whatever the browser's time zone.
 */
const romeDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" of the given instant in Europe/Rome. */
export function romeDateKey(date: Date): string {
  return romeDay.format(date);
}

export interface TonightCandidate {
  id: string;
  event_date: string;
  status?: string;
}

/** The published event that takes place today in Rome, if any. */
export function pickTonightEvent<T extends TonightCandidate>(events: T[], now: Date): T | null {
  const today = romeDateKey(now);
  return (
    events.find(
      (e) =>
        (e.status === undefined || e.status === "published") &&
        romeDateKey(new Date(e.event_date)) === today,
    ) ?? null
  );
}

export function countInside(guests: { attendedAt: string | null }[]): number {
  return guests.filter((g) => Boolean(g.attendedAt)).length;
}
