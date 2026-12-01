import { describe, it, expect } from "vitest";
import {
  signCheckinToken,
  verifyCheckinToken,
  buildPassUrl,
  extractScannedToken,
} from "./qr-token";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const OTHER_SECRET = "another-signing-secret-at-least-32-chars";
const REGISTRATION_ID = "11111111-1111-4111-8111-111111111111";

describe("signCheckinToken", () => {
  it("produces the same token for the same registration and secret", () => {
    expect(signCheckinToken(REGISTRATION_ID, SECRET)).toBe(
      signCheckinToken(REGISTRATION_ID, SECRET),
    );
  });

  it("produces a different token under a different secret", () => {
    expect(signCheckinToken(REGISTRATION_ID, SECRET)).not.toBe(
      signCheckinToken(REGISTRATION_ID, OTHER_SECRET),
    );
  });

  it("produces a different token for a different registration", () => {
    const other = "22222222-2222-4222-8222-222222222222";
    expect(signCheckinToken(REGISTRATION_ID, SECRET)).not.toBe(signCheckinToken(other, SECRET));
  });

  it("stays short enough to keep the QR readable on a phone screen", () => {
    expect(signCheckinToken(REGISTRATION_ID, SECRET).length).toBeLessThanOrEqual(64);
  });

  it("uses only URL-safe characters", () => {
    expect(signCheckinToken(REGISTRATION_ID, SECRET)).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("refuses an id that is not a uuid", () => {
    expect(() => signCheckinToken("not-a-uuid", SECRET)).toThrow();
  });

  it("refuses an empty secret, so a misconfigured env cannot produce forgeable passes", () => {
    expect(() => signCheckinToken(REGISTRATION_ID, "")).toThrow();
  });
});

describe("verifyCheckinToken", () => {
  it("accepts a token it just signed and returns the registration id", () => {
    const token = signCheckinToken(REGISTRATION_ID, SECRET);
    expect(verifyCheckinToken(token, SECRET)).toEqual({
      valid: true,
      registrationId: REGISTRATION_ID,
    });
  });

  it("rejects a token signed with another secret", () => {
    const token = signCheckinToken(REGISTRATION_ID, OTHER_SECRET);
    expect(verifyCheckinToken(token, SECRET)).toEqual({ valid: false, reason: "bad_signature" });
  });

  it("rejects a token whose payload was edited to point at someone else", () => {
    const token = signCheckinToken(REGISTRATION_ID, SECRET);
    const [version, , signature] = token.split(".");
    const forged = [version, "AAAAAAAAAAAAAAAAAAAAAA", signature].join(".");
    expect(verifyCheckinToken(forged, SECRET)).toEqual({ valid: false, reason: "bad_signature" });
  });

  it("rejects a string that is not a token at all", () => {
    expect(verifyCheckinToken("ciao", SECRET)).toEqual({ valid: false, reason: "malformed" });
  });

  it("rejects an empty string", () => {
    expect(verifyCheckinToken("", SECRET)).toEqual({ valid: false, reason: "malformed" });
  });

  it("rejects a token from a future version prefix instead of guessing", () => {
    const token = signCheckinToken(REGISTRATION_ID, SECRET);
    const forged = token.replace(/^BS1\./, "BS9.");
    expect(verifyCheckinToken(forged, SECRET)).toEqual({ valid: false, reason: "malformed" });
  });
});

describe("buildPassUrl / extractScannedToken", () => {
  const token = signCheckinToken(REGISTRATION_ID, SECRET);

  it("builds a pass URL that carries the token", () => {
    const url = buildPassUrl("https://blacksheep-community.com", token);
    expect(url).toContain(token);
    expect(url.startsWith("https://blacksheep-community.com/")).toBe(true);
  });

  it("reads the token back from a scanned pass URL", () => {
    const url = buildPassUrl("https://blacksheep-community.com", token);
    expect(extractScannedToken(url)).toBe(token);
  });

  it("reads the token back when the phone appends tracking noise", () => {
    const url = `${buildPassUrl("https://blacksheep-community.com", token)}?utm_source=camera`;
    expect(extractScannedToken(url)).toBe(token);
  });

  it("accepts a bare token, in case the scanner reads the raw payload", () => {
    expect(extractScannedToken(token)).toBe(token);
  });

  it("trims whitespace left by the scanner", () => {
    expect(extractScannedToken(`  ${token}\n`)).toBe(token);
  });

  it("returns null for anything that is not one of ours", () => {
    expect(extractScannedToken("https://example.com/qualcosa")).toBeNull();
  });
});
