import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { EventsListItems } from "./EventsListItems";
import type { EventCardData } from "./EventCard";

// Loose on purpose: lib.dom already types startViewTransition, the tests stub it.
type DocWithVT = { startViewTransition?: unknown };

const events: EventCardData[] = [
  {
    id: "1",
    slug: "a",
    title: "Night A",
    event_date: "2026-05-15T19:00:00Z",
    venue: "11 Clubroom",
  },
];

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  global.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
    root = null;
    rootMargin = "";
    thresholds = [];
  } as unknown as typeof IntersectionObserver;
});
afterEach(() => {
  cleanup();
  delete (document as unknown as DocWithVT).startViewTransition;
});

describe("EventsListItems — F14 card to dialog", () => {
  it("opens the dialog inside a view transition, with the date as its header and the dialog already open", () => {
    let openInsideUpdate = false;
    (document as unknown as DocWithVT).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      openInsideUpdate = !!document.querySelector("dialog[open]");
      return {
        finished: Promise.resolve(),
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
      };
    });
    render(<EventsListItems events={events} />);
    fireEvent.click(screen.getByRole("button", { name: /Entra in lista/i }));

    expect((document as unknown as DocWithVT).startViewTransition).toHaveBeenCalledOnce();
    expect(openInsideUpdate).toBe(true);
    expect(screen.getByRole("heading", { name: "ENTRA IN LISTA" })).toBeInTheDocument();
    const header = document.querySelector(".bs-dialog-date");
    expect(header).not.toBeNull();
    expect(header).toHaveTextContent("15");
    // The card no longer carries the transition name.
    expect(document.querySelector('[data-vt-source="true"]')).toBeNull();
  });

  it("opens the dialog directly where View Transitions do not exist", () => {
    render(<EventsListItems events={events} />);
    fireEvent.click(screen.getByRole("button", { name: /Entra in lista/i }));
    expect(screen.getByRole("heading", { name: "ENTRA IN LISTA" })).toBeInTheDocument();
  });
});
