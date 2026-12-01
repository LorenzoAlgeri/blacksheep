"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { EventCard, type EventCardData } from "./EventCard";
import { EventRegistrationFlow } from "./EventRegistrationFlow";
import { openWithViewTransition } from "@/components/firma/public/view-transition";

interface EventsListItemsProps {
  events: EventCardData[];
}

export function EventsListItems({ events }: EventsListItemsProps) {
  const [activeEvent, setActiveEvent] = useState<EventCardData | null>(null);

  // F14: the clicked card's date block morphs into the dialog header. The
  // dialog must already be open (showModal runs in its effect) when the update
  // callback returns, hence flushSync: the effects of a sync update are
  // flushed before flushSync returns.
  function openFlow(event: EventCardData) {
    const source =
      Array.from(document.querySelectorAll<HTMLElement>("[data-bs-date-block]")).find(
        (el) => el.dataset.bsDateBlock === event.id,
      ) ?? null;
    openWithViewTransition(source, () => {
      flushSync(() => setActiveEvent(event));
    });
  }

  return (
    <>
      <ol className="flex flex-col gap-6 md:gap-8 list-none p-0">
        {events.map((event, index) => (
          <li key={event.id}>
            <EventCard event={event} index={index} onRegisterClick={openFlow} />
          </li>
        ))}
      </ol>
      {activeEvent && (
        <EventRegistrationFlow event={activeEvent} onClose={() => setActiveEvent(null)} />
      )}
    </>
  );
}
