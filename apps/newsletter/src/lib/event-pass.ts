import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatEventDate } from "./dates";
import { buildPassUrl } from "./qr-token";

/**
 * The pass a guest shows at the door: one small page, big QR, the few facts
 * they need if the phone dies and they have to say them out loud.
 *
 * Deliberately not a full A4: on a phone screen a small page renders as one
 * tappable image, and printed it is a card. The QR is the only machine-readable
 * part; the token never appears as text, so a photo of the page cannot be
 * retyped into a fake pass.
 */

/** 105 x 148 mm (A6) in PDF points. */
export const PASS_PAGE_SIZE = { width: 298, height: 420 } as const;

const CREAM = rgb(1, 1, 0.953);
const NIGHT = rgb(0.012, 0.071, 0.29);

export type EventPassInput = {
  eventTitle: string;
  eventDate: string;
  venue: string;
  guestName?: string;
  /** Signed check-in token; encoded in the QR, never printed as text. */
  token: string;
  siteUrl: string;
};

export function buildPassLines(input: EventPassInput): string[] {
  const lines = [input.eventTitle, formatEventDate(input.eventDate), input.venue];
  const name = input.guestName?.trim();
  if (name) lines.push(name);
  return lines.filter((line) => line.trim().length > 0);
}

/**
 * pdf-lib's standard fonts are WinAnsi-encoded and throw on characters outside
 * that set (an em dash pasted into an event title is enough). Anything the
 * font cannot draw is replaced rather than failing the whole pass.
 */
function toWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

export async function renderEventPassPdf(input: EventPassInput): Promise<Uint8Array> {
  const qrDataUrl = await QRCode.toDataURL(buildPassUrl(input.siteUrl, input.token), {
    errorCorrectionLevel: "M",
    margin: 1,
    scale: 8,
    color: { dark: "#03124aff", light: "#fffff3ff" },
  });

  const pdf = await PDFDocument.create();
  pdf.setTitle(`${input.eventTitle} — pass`);
  pdf.setProducer("BLACK SHEEP");

  const page = pdf.addPage([PASS_PAGE_SIZE.width, PASS_PAGE_SIZE.height]);
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PASS_PAGE_SIZE.width,
    height: PASS_PAGE_SIZE.height,
    color: NIGHT,
  });

  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  // pdf-lib accepts the data URI directly; a Buffer from another realm trips
  // its instanceof check under the test runner.
  const qrImage = await pdf.embedPng(qrDataUrl);
  const qrSize = 190;
  page.drawImage(qrImage, {
    x: (PASS_PAGE_SIZE.width - qrSize) / 2,
    y: PASS_PAGE_SIZE.height - qrSize - 46,
    width: qrSize,
    height: qrSize,
  });

  page.drawText("BLACK SHEEP", {
    x: 24,
    y: PASS_PAGE_SIZE.height - 30,
    size: 12,
    font: bold,
    color: CREAM,
  });

  const [title, ...rest] = buildPassLines(input);
  let cursor = PASS_PAGE_SIZE.height - qrSize - 84;

  page.drawText(toWinAnsi(title).toUpperCase(), {
    x: 24,
    y: cursor,
    size: 13,
    font: bold,
    color: CREAM,
    maxWidth: PASS_PAGE_SIZE.width - 48,
    lineHeight: 16,
  });
  cursor -= 30;

  for (const line of rest) {
    page.drawText(toWinAnsi(line), {
      x: 24,
      y: cursor,
      size: 10,
      font: regular,
      color: CREAM,
      maxWidth: PASS_PAGE_SIZE.width - 48,
      lineHeight: 13,
    });
    cursor -= 18;
  }

  page.drawText("Mostra questo codice all'ingresso.", {
    x: 24,
    y: 26,
    size: 8,
    font: regular,
    color: rgb(1, 1, 0.953),
    opacity: 0.5,
  });

  return pdf.save();
}
