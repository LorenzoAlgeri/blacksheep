/**
 * When a night ends, and when its door link stops working.
 *
 * Events only store a start time. The admin picks the closing time while
 * creating the link, as the clock on the wall in Milan.
 */

/** Lorenzo, 2026-12-29: the link lasts 12 hours after the end of the night. */
const HOURS_AFTER_END = 12;

const ROME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** The wall clock in Rome at that instant, as if it were a UTC timestamp. */
function romeWallClock(instant: number): number {
  const part = Object.fromEntries(
    ROME.formatToParts(instant).map(({ type, value }) => [type, Number(value)]),
  );
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute);
}

/** First time the clock in Rome shows `endTime` ("HH:MM") after the event starts. */
export function nightEnd(eventDate: string, endTime: string): Date {
  const [hours, minutes] = endTime.split(":").map(Number);
  const startWall = romeWallClock(Date.parse(eventDate));

  const endDay = new Date(startWall);
  endDay.setUTCHours(hours, minutes, 0, 0);
  if (endDay.getTime() <= startWall) endDay.setUTCDate(endDay.getUTCDate() + 1);
  const endWall = endDay.getTime();

  // The offset has to be read at the end of the night, not at its start: twice a
  // year the clocks change in between. Two passes settle it.
  let instant = endWall;
  for (let i = 0; i < 2; i++) instant = endWall - (romeWallClock(instant) - instant);
  return new Date(instant);
}

export function doorLinkExpiry(end: Date): Date {
  return new Date(end.getTime() + HOURS_AFTER_END * 60 * 60 * 1000);
}
