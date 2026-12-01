import { describe, it, expect } from "vitest";
import { buildPassUrl, extractScannedToken, signCheckinToken } from "@/lib/qr-token";
import { passQrValueFromScreenUrl, qrModulesPath } from "./pass-qr";
import { shortHash } from "./hash";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const TOKEN = signCheckinToken("11111111-1111-4111-8111-111111111111", SECRET);

describe("passQrValueFromScreenUrl", () => {
  it("rebuilds exactly what the PDF QR encodes, and the door scanner reads it back", () => {
    const site = "https://bs.example.com/newsletter";
    const screenUrl = `${site}/api/events/pass?pass=${encodeURIComponent(TOKEN)}`;
    const value = passQrValueFromScreenUrl(screenUrl);
    expect(value).toBe(buildPassUrl(site, TOKEN));
    expect(extractScannedToken(value!)).toBe(TOKEN);
  });

  it("refuses the email link (subscriber token) and anything that is not a pass", () => {
    expect(
      passQrValueFromScreenUrl("https://bs.example.com/api/events/pass?token=abc&event_slug=x"),
    ).toBeNull();
    expect(passQrValueFromScreenUrl("https://bs.example.com/api/events/pass?pass=nope")).toBeNull();
    expect(passQrValueFromScreenUrl("not a url")).toBeNull();
    expect(passQrValueFromScreenUrl(null)).toBeNull();
  });
});

describe("qrModulesPath", () => {
  it("returns a square matrix with dark modules as one SVG path", () => {
    const { size, d } = qrModulesPath("https://bs.example.com/pass/x");
    expect(size).toBeGreaterThanOrEqual(21);
    expect(d).toMatch(/^M\d+ \d+h1v1h-1z/);
  });
});

describe("shortHash", () => {
  it("is stable, short and never the input itself", () => {
    expect(shortHash(TOKEN)).toBe(shortHash(TOKEN));
    expect(shortHash(TOKEN)).not.toContain(TOKEN.slice(4, 12));
    expect(shortHash(TOKEN).length).toBeLessThanOrEqual(8);
    expect(shortHash("a")).not.toBe(shortHash("b"));
  });
});
