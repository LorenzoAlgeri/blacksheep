import { describe, it, expect } from "vitest";
import { isExpiredPending, SUNSET_AFTER_DAYS } from "./sunset";

const NOW = new Date("2026-09-01T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

describe("isExpiredPending", () => {
  it("expires a pending subscriber older than the sunset window", () => {
    expect(isExpiredPending({ status: "pending", created_at: daysAgo(15) }, NOW)).toBe(true);
  });

  it("keeps a pending subscriber inside the window", () => {
    expect(isExpiredPending({ status: "pending", created_at: daysAgo(13) }, NOW)).toBe(false);
  });

  it("keeps a subscriber exactly on the boundary", () => {
    expect(
      isExpiredPending({ status: "pending", created_at: daysAgo(SUNSET_AFTER_DAYS) }, NOW),
    ).toBe(false);
  });

  it("never expires a confirmed subscriber, however old", () => {
    expect(isExpiredPending({ status: "confirmed", created_at: daysAgo(400) }, NOW)).toBe(false);
  });

  it("never expires a blocked subscriber", () => {
    expect(isExpiredPending({ status: "blocked", created_at: daysAgo(400) }, NOW)).toBe(false);
  });

  it("never re-expires an already expired subscriber", () => {
    expect(isExpiredPending({ status: "expired", created_at: daysAgo(400) }, NOW)).toBe(false);
  });

  it("uses subscribed_at when present, since it is the real opt-in moment", () => {
    expect(
      isExpiredPending(
        { status: "pending", created_at: daysAgo(30), subscribed_at: daysAgo(2) },
        NOW,
      ),
    ).toBe(false);
  });

  // Characterization: documents why a re-subscription must refresh subscribed_at.
  // A stale value wins over a recent created_at, so a pending row that keeps its
  // old subscribed_at is swept even though the person has just opted in again.
  it("characterization: a stale subscribed_at expires a pending row whatever created_at says", () => {
    expect(
      isExpiredPending(
        { status: "pending", created_at: daysAgo(1), subscribed_at: daysAgo(30) },
        NOW,
      ),
    ).toBe(true);
  });

  it("keeps a row with no usable date rather than expiring it blindly", () => {
    expect(isExpiredPending({ status: "pending", created_at: null }, NOW)).toBe(false);
  });

  it("keeps a row with an unparsable date", () => {
    expect(isExpiredPending({ status: "pending", created_at: "not-a-date" }, NOW)).toBe(false);
  });

  it("sunsets after 14 days, the window Google/Yahoo bulk rules make sensible", () => {
    expect(SUNSET_AFTER_DAYS).toBe(14);
  });
});
