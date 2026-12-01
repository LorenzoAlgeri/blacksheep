"use client";

/**
 * F11 — "STASERA · N dentro": on the evening of an event the admin header
 * shows how many people are inside, live, and opens on the registrations.
 * Reads only existing admin APIs: the events list and the event's door
 * guest list (the one endpoint that says who is inside). Only the count
 * is kept; the guest list itself is dropped right away.
 * Reference: pixlpin.com/d/interactive-live-session-pill-and-modal-animation.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { RollingNumber } from "../RollingNumber";
import { countInside, pickTonightEvent, type TonightCandidate } from "./tonight";

/**
 * Refresh while the tab is visible. Data refresh, not an animation loop.
 * Kept at 2 minutes because the guest list endpoint is heavy (it recounts
 * history across all events and signs every token): a count-only endpoint
 * would be the right fix.
 */
const REFRESH_MS = 120_000;

interface TonightPillProps {
  basePath: string;
  /** Injected clock for tests. */
  now?: () => Date;
}

interface Tonight {
  eventId: string;
  inside: number;
}

export function TonightPill({ basePath, now = () => new Date() }: TonightPillProps) {
  const [tonight, setTonight] = useState<Tonight | null>(null);

  useEffect(() => {
    let cancelled = false;
    let eventId: string | null = null;

    async function findEvent(): Promise<string | null> {
      const res = await fetch(
        `${basePath}/api/admin/events?status=published&sort=event_date_desc&pageSize=50`,
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { events?: TonightCandidate[] };
      return pickTonightEvent(data.events ?? [], now())?.id ?? null;
    }

    async function refresh() {
      try {
        if (!eventId) eventId = await findEvent();
        if (!eventId) {
          if (!cancelled) setTonight(null);
          return;
        }
        const res = await fetch(`${basePath}/api/admin/events/${eventId}/guestlist`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setTonight(null);
          return;
        }
        const data = (await res.json()) as { guests?: { attendedAt: string | null }[] };
        const inside = countInside(data.guests ?? []);
        if (!cancelled) setTonight({ eventId, inside });
      } catch {
        if (!cancelled) setTonight(null);
      }
    }

    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // `now` is a test seam; the effect runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePath]);

  if (!tonight) return null;

  return (
    <Link href={`/admin/events/${tonight.eventId}/registrations`} className="firma-tonight">
      <span className="firma-tonight__dot" aria-hidden="true" />
      <span>STASERA ·</span> <RollingNumber value={tonight.inside} /> <span>dentro</span>
    </Link>
  );
}
