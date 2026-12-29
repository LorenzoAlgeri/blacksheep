// @vitest-environment node
import { describe, it, expect } from "vitest";
import { signDoorToken, verifyDoorToken } from "./door-token";
import { signCheckinToken, verifyCheckinToken } from "./qr-token";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const EVENT = "55555555-5555-4555-8555-555555555555";
const OTHER_EVENT = "66666666-6666-4666-8666-666666666666";
const EXPIRES = new Date("2027-01-05T16:00:00.000Z");
const BEFORE = new Date("2027-01-05T15:59:59.000Z");
const token = signDoorToken({ eventId: EVENT, expiresAt: EXPIRES }, SECRET);

describe("door token", () => {
  it("carries the night and the expiry it was signed for", () => {
    expect(verifyDoorToken(token, SECRET, BEFORE)).toEqual({
      valid: true,
      eventId: EVENT,
      expiresAt: EXPIRES,
    });
  });

  it("stops working at the expiry, and still says which night it was", () => {
    expect(verifyDoorToken(token, SECRET, EXPIRES)).toEqual({
      valid: false,
      reason: "expired",
      eventId: EVENT,
    });
  });

  it("refuses an expiry pushed forward by hand", () => {
    const later = signDoorToken(
      { eventId: EVENT, expiresAt: new Date("2028-01-01T00:00:00Z") },
      SECRET,
    );
    const forged = [...later.split(".").slice(0, 3), token.split(".")[3]].join(".");
    expect(verifyDoorToken(forged, SECRET, BEFORE)).toEqual({
      valid: false,
      reason: "bad_signature",
    });
  });

  it("refuses the night swapped for another one", () => {
    const other = signDoorToken({ eventId: OTHER_EVENT, expiresAt: EXPIRES }, SECRET);
    const [v, , exp, sig] = token.split(".");
    const forged = [v, other.split(".")[1], exp, sig].join(".");
    expect(verifyDoorToken(forged, SECRET, BEFORE)).toMatchObject({ reason: "bad_signature" });
  });

  it("refuses a token signed with another secret", () => {
    const foreign = signDoorToken({ eventId: EVENT, expiresAt: EXPIRES }, "another-secret");
    expect(verifyDoorToken(foreign, SECRET, BEFORE)).toMatchObject({ reason: "bad_signature" });
  });

  it("keeps passes and door links apart, even with the same secret and uuid", () => {
    const pass = signCheckinToken(EVENT, SECRET);
    expect(verifyDoorToken(pass, SECRET, BEFORE)).toMatchObject({ valid: false });
    expect(verifyCheckinToken(token, SECRET)).toMatchObject({ valid: false });
  });

  it.each(["", "DP1", "DP1.a.b.c", `${token}.x`, "../../etc"])("refuses rubbish: %s", (value) => {
    expect(verifyDoorToken(value, SECRET, BEFORE)).toEqual({ valid: false, reason: "malformed" });
  });

  it("never signs or accepts anything without a secret", () => {
    expect(() => signDoorToken({ eventId: EVENT, expiresAt: EXPIRES }, "")).toThrow();
    expect(verifyDoorToken(token, "", BEFORE)).toMatchObject({ valid: false });
  });

  it("only signs a real event id and a real date", () => {
    expect(() => signDoorToken({ eventId: "nope", expiresAt: EXPIRES }, SECRET)).toThrow();
    expect(() => signDoorToken({ eventId: EVENT, expiresAt: new Date("x") }, SECRET)).toThrow();
  });
});
