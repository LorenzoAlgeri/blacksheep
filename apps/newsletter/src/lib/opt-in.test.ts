import { describe, it, expect } from "vitest";
import { optInRestartFields } from "./opt-in";
import { isExpiredPending } from "./sunset";
import { getFollowUpEligibility } from "./follow-up";

const NOW = new Date("2026-10-07T10:00:00.000Z");

describe("optInRestartFields", () => {
  it("restarts the opt-in cycle: subscribed_at = now, counters cleared", () => {
    expect(optInRestartFields(NOW)).toEqual({
      subscribed_at: "2026-10-07T10:00:00.000Z",
      follow_up_count: 0,
      follow_up_last_sent_at: null,
    });
  });

  it("defaults to the current time when no date is passed", () => {
    const before = Date.now();
    const { subscribed_at } = optInRestartFields();
    const after = Date.now();

    const stamped = new Date(subscribed_at).getTime();
    expect(stamped).toBeGreaterThanOrEqual(before);
    expect(stamped).toBeLessThanOrEqual(after);
  });

  // Characterization: these pass against the existing sunset / follow-up code
  // as soon as the helper exists. They pin the reason the helper exists, so a
  // future change to either policy cannot silently re-open the bug.
  it("characterization: a re-opted-in row is not swept by the sunset cron the same night", () => {
    const reOptedIn = {
      status: "pending",
      created_at: "2025-01-01T00:00:00.000Z",
      ...optInRestartFields(NOW),
    };
    expect(isExpiredPending(reOptedIn, NOW)).toBe(false);
  });

  it("characterization: a re-opted-in row gets the full follow-up cycle again", () => {
    const reOptedIn = {
      id: "sub-1",
      email: "a@example.com",
      name: null,
      token: "tok",
      status: "pending",
      created_at: "2025-01-01T00:00:00.000Z",
      ...optInRestartFields(NOW),
    };
    const eligibility = getFollowUpEligibility(reOptedIn, NOW);
    expect(eligibility).toMatchObject({ eligible: false, reason: "WAIT_INTERVAL" });
  });
});
