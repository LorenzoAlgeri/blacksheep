import { describe, it, expect } from "vitest";
import { buildGuestIndex, matchScan, type GuestEntry } from "./checkin-scan";
import { signCheckinToken } from "./qr-token";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

const TOKEN_A = signCheckinToken(ID_A, SECRET);
const TOKEN_B = signCheckinToken(ID_B, SECRET);
const TOKEN_C = signCheckinToken(ID_C, SECRET);

const GUESTS: GuestEntry[] = [
  {
    registrationId: ID_A,
    token: TOKEN_A,
    name: "Mario Rossi",
    gender: "male",
    email: "mario.rossi@test.com",
    registrationsCount: 3,
    attendanceCount: 2,
    attendedAt: null,
  },
  {
    registrationId: ID_B,
    token: TOKEN_B,
    name: null,
    gender: "female",
    email: null,
    registrationsCount: null,
    attendanceCount: null,
    attendedAt: null,
  },
  {
    registrationId: ID_C,
    token: TOKEN_C,
    name: "Giulia Bianchi",
    gender: "female",
    email: "giulia.bianchi@test.com",
    registrationsCount: 1,
    attendanceCount: 0,
    attendedAt: "2026-09-15T00:12:00.000Z",
  },
];

const index = buildGuestIndex(GUESTS);

describe("matchScan", () => {
  it("lets in a guest on the list who has not entered yet", () => {
    const result = matchScan(TOKEN_A, index, new Set());
    expect(result.status).toBe("ok");
    expect(result.guest?.name).toBe("Mario Rossi");
  });

  it("accepts the pass URL as scanned by a phone camera", () => {
    const result = matchScan(`https://blacksheep-community.com/pass/${TOKEN_A}`, index, new Set());
    expect(result.status).toBe("ok");
  });

  it("flags a guest already marked present in the downloaded list", () => {
    const result = matchScan(TOKEN_C, index, new Set());
    expect(result.status).toBe("already");
    // Narrowed after the assertion above: the union only carries attendedAt here.
    if (result.status === "already") {
      expect(result.attendedAt).toBe("2026-09-15T00:12:00.000Z");
    }
  });

  it("flags the second scan of the same pass during this shift", () => {
    const scannedNow = new Set([ID_A]);
    const result = matchScan(TOKEN_A, index, scannedNow);
    expect(result.status).toBe("already");
  });

  it("rejects a pass issued for another event", () => {
    const otherEventToken = signCheckinToken("44444444-4444-4444-8444-444444444444", SECRET);
    const result = matchScan(otherEventToken, index, new Set());
    expect(result.status).toBe("unknown");
  });

  it("rejects a QR that is not one of ours", () => {
    expect(matchScan("https://example.com/qualcosa", index, new Set()).status).toBe("invalid");
  });

  it("rejects an empty scan", () => {
    expect(matchScan("", index, new Set()).status).toBe("invalid");
  });

  it("returns the guest so the door can greet them by name", () => {
    expect(matchScan(TOKEN_A, index, new Set()).guest?.registrationId).toBe(ID_A);
  });

  it("handles a guest with no name without printing 'null'", () => {
    const result = matchScan(TOKEN_B, index, new Set());
    expect(result.status).toBe("ok");
    expect(result.guest?.name).toBeNull();
  });
});

describe("buildGuestIndex", () => {
  it("indexes every guest by token", () => {
    expect(index.size).toBe(3);
  });

  it("survives an empty list — an event with no registrations yet", () => {
    const empty = buildGuestIndex([]);
    expect(matchScan(TOKEN_A, empty, new Set()).status).toBe("unknown");
  });
});
