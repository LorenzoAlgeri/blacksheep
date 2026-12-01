import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { EventCountdown, romeDaysUntil } from "./EventCountdown";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// 2026-12-01 is a Tuesday; Rome is UTC+1 in December.
const NOW = new Date("2026-12-01T10:00:00Z").getTime();

describe("romeDaysUntil", () => {
  it("counts Rome calendar days, not 24-hour blocks", () => {
    // 23:30 Rome tonight is still today.
    expect(romeDaysUntil("2026-12-01T22:30:00Z", NOW)).toBe(0);
    // 00:30 Rome on the 2nd is tomorrow even if only 15 hours away.
    expect(romeDaysUntil("2026-12-01T23:30:00Z", NOW)).toBe(1);
    expect(romeDaysUntil("2026-12-04T21:00:00Z", NOW)).toBe(3);
    expect(romeDaysUntil("2026-11-30T21:00:00Z", NOW)).toBe(-1);
  });
});

describe("EventCountdown (F20)", () => {
  function at(now: number) {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  }

  it("says «stasera» on the day of the event", () => {
    at(NOW);
    const { container } = render(<EventCountdown eventDate="2026-12-01T21:00:00Z" />);
    expect(container).toHaveTextContent(/stasera/i);
  });

  it("says «tra N giorni» with rolling digits within a week", () => {
    at(NOW);
    const { container } = render(<EventCountdown eventDate="2026-12-04T21:00:00Z" />);
    // RollingNumber renders the digits twice (sr-only + animated copy).
    expect(container).toHaveTextContent(/^tra .* giorni$/i);
    expect(container.querySelector(".firma-roll .sr-only")).toHaveTextContent("3");
  });

  it("says «domani» the day before", () => {
    at(NOW);
    const { container } = render(<EventCountdown eventDate="2026-12-02T21:00:00Z" />);
    expect(container).toHaveTextContent(/domani/i);
  });

  it("stays silent a week or more ahead, and after the event", () => {
    at(NOW);
    const far = render(<EventCountdown eventDate="2026-12-08T21:00:00Z" />);
    expect(far.container).toBeEmptyDOMElement();
    far.unmount();
    const past = render(<EventCountdown eventDate="2026-11-30T21:00:00Z" />);
    expect(past.container).toBeEmptyDOMElement();
  });

  it("never blinks: no infinite animation class", () => {
    at(NOW);
    const { container } = render(<EventCountdown eventDate="2026-12-04T21:00:00Z" />);
    expect(container.innerHTML).not.toMatch(/animate-pulse|animate-ping|blink/);
  });
});
