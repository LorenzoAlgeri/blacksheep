import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildPassLines, renderEventPassPdf, PASS_PAGE_SIZE } from "./event-pass";
import { signCheckinToken } from "./qr-token";

// Built with the real signer rather than pasted as a literal: the pass must be
// exercised with a token of the exact shape the door app will scan.
const TOKEN = signCheckinToken(
  "11111111-1111-4111-8111-111111111111",
  "test-signing-secret-at-least-32-chars-long",
);

const BASE = {
  eventTitle: "BLACK SHEEP — Monday Night",
  eventDate: "2026-09-14T21:00:00.000Z",
  venue: "11 Clubroom · Corso Como · Milano",
  guestName: "Mario Rossi",
  token: TOKEN,
  siteUrl: "https://blacksheep-community.com/newsletter",
};

describe("buildPassLines", () => {
  it("puts the event title first", () => {
    expect(buildPassLines(BASE)[0]).toContain("Monday Night");
  });

  it("shows the date in Italian", () => {
    const lines = buildPassLines(BASE).join(" | ");
    expect(lines).toMatch(/set/i);
    expect(lines).toContain("2026");
  });

  it("shows the venue", () => {
    expect(buildPassLines(BASE).join(" | ")).toContain("11 Clubroom");
  });

  it("shows the guest name when there is one", () => {
    expect(buildPassLines(BASE).join(" | ")).toContain("Mario Rossi");
  });

  it("omits the name line entirely when the guest never gave one", () => {
    const lines = buildPassLines({ ...BASE, guestName: undefined });
    expect(lines.some((l) => l.trim() === "")).toBe(false);
    expect(lines.join(" | ")).not.toContain("undefined");
  });

  it("never prints the raw token: the QR carries it, the text must not", () => {
    expect(buildPassLines(BASE).join(" | ")).not.toContain(TOKEN);
  });
});

describe("renderEventPassPdf", () => {
  it("produces a loadable single-page PDF", async () => {
    const bytes = await renderEventPassPdf(BASE);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });

  it("uses the pass page size", async () => {
    const bytes = await renderEventPassPdf(BASE);
    const pdf = await PDFDocument.load(bytes);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round(width)).toBe(PASS_PAGE_SIZE.width);
    expect(Math.round(height)).toBe(PASS_PAGE_SIZE.height);
  });

  it("embeds the QR image, so the file is heavier than the text alone", async () => {
    const withQr = await renderEventPassPdf(BASE);
    expect(withQr.byteLength).toBeGreaterThan(3000);
  });

  it("renders a pass for a guest with no name", async () => {
    const bytes = await renderEventPassPdf({ ...BASE, guestName: undefined });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });

  it("survives a title with accented characters", async () => {
    const bytes = await renderEventPassPdf({ ...BASE, eventTitle: "Notte perché è così" });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });
});
