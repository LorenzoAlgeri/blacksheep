"use client";

/**
 * F20 (Fase 3, partial) — «tra N giorni» / «domani» / «stasera» when the
 * event is less than a week away, with digits that roll (F4) when the day
 * changes. Never a ticking or blinking timer. Seats left are not shown: the
 * public events API deliberately does not expose registration counts.
 *
 * Rendered only after hydration (the server does not know the visitor's
 * "now"), counted in Europe/Rome calendar days.
 * References: pixlpin.com/d/slot-text-animation-library,
 * pixlpin.com/d/wix-studio-two-feature-countdown-carousel-teaser.
 */
import { useSyncExternalStore } from "react";
import { RollingNumber } from "../RollingNumber";

const ROME_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const DAY_MS = 86_400_000;
const REFRESH_MS = 60_000;

function romeDayNumber(ms: number): number {
  const [y, m, d] = ROME_DAY.format(new Date(ms)).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** Whole Europe/Rome calendar days from `nowMs` to the event (negative if past). */
export function romeDaysUntil(eventIso: string, nowMs: number): number {
  const eventMs = new Date(eventIso).getTime();
  if (Number.isNaN(eventMs)) return Number.NaN;
  return romeDayNumber(eventMs) - romeDayNumber(nowMs);
}

function subscribeMinute(callback: () => void) {
  const id = setInterval(callback, REFRESH_MS);
  return () => clearInterval(id);
}
const minuteSnapshot = () => Math.floor(Date.now() / REFRESH_MS);
const serverSnapshot = () => null;

interface EventCountdownProps {
  eventDate: string;
  className?: string;
}

export function EventCountdown({ eventDate, className = "" }: EventCountdownProps) {
  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, serverSnapshot);
  if (minute === null) return null;

  const days = romeDaysUntil(eventDate, minute * REFRESH_MS);
  if (!Number.isFinite(days) || days < 0 || days >= 7) return null;

  return (
    <p className={`bs-countdown ${className}`} data-countdown>
      {days === 0 ? (
        "stasera"
      ) : days === 1 ? (
        "domani"
      ) : (
        <>
          tra <RollingNumber value={days} /> giorni
        </>
      )}
    </p>
  );
}
