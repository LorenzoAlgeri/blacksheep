// @vitest-environment node
import { describe, it, expect } from "vitest";
import { nightEnd, doorLinkExpiry } from "./door-time";

describe("nightEnd", () => {
  it("takes the first 05:00 in Rome after a night that starts at 23:00", () => {
    // 4 Jan 2027 23:00 Rome -> 5 Jan 05:00 Rome (UTC+1)
    expect(nightEnd("2027-01-04T22:00:00Z", "05:00").toISOString()).toBe(
      "2027-01-05T04:00:00.000Z",
    );
  });

  it("stays on the same day when the night ends before midnight", () => {
    expect(nightEnd("2027-01-04T17:00:00Z", "23:30").toISOString()).toBe(
      "2027-01-04T22:30:00.000Z",
    );
  });

  it("handles a night that starts after midnight", () => {
    expect(nightEnd("2027-01-04T23:30:00Z", "05:00").toISOString()).toBe(
      "2027-01-05T04:00:00.000Z",
    );
  });

  it("reads the clock on the wall when daylight saving ends during the night", () => {
    // Sat 24 Oct 2026 23:00 is UTC+2, Sun 05:00 is already UTC+1
    expect(nightEnd("2026-10-24T21:00:00Z", "05:00").toISOString()).toBe(
      "2026-10-25T04:00:00.000Z",
    );
  });

  it("reads the clock on the wall when daylight saving starts during the night", () => {
    // Sat 27 Mar 2027 23:00 is UTC+1, Sun 05:00 is already UTC+2
    expect(nightEnd("2027-03-27T22:00:00Z", "05:00").toISOString()).toBe(
      "2027-03-28T03:00:00.000Z",
    );
  });

  it("crosses the end of the year", () => {
    expect(nightEnd("2026-12-31T22:00:00Z", "06:00").toISOString()).toBe(
      "2027-01-01T05:00:00.000Z",
    );
  });
});

describe("doorLinkExpiry", () => {
  it("is 12 hours after the end of the night", () => {
    expect(doorLinkExpiry(new Date("2027-01-05T04:00:00Z")).toISOString()).toBe(
      "2027-01-05T16:00:00.000Z",
    );
  });
});
