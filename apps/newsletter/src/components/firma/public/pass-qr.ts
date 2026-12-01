import QRCode from "qrcode";

/**
 * F6 / F17 — the pass QR drawn on screen.
 *
 * It must encode exactly what the PDF encodes (`buildPassUrl(siteUrl, token)`
 * in `src/lib/qr-token.ts`), so the door scanner treats both the same. That
 * module imports Node's crypto, so the URL shape is repeated here for the
 * browser; `pass-qr.test.ts` checks the two stay equal.
 */
const PASS_TOKEN = /^BS1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{16}$/;
const SCREEN_PASS_PATH = "/api/events/pass";

/**
 * The confirmation screen gets `${siteUrl}/api/events/pass?pass=<token>` (the
 * pass's own signed token, never the subscriber token). Returns the QR payload
 * `${siteUrl}/pass/<token>`, or null for anything else (the email link with the
 * subscriber token included).
 */
export function passQrValueFromScreenUrl(passUrl: string | null | undefined): string | null {
  if (!passUrl) return null;
  let url: URL;
  try {
    url = new URL(passUrl);
  } catch {
    return null;
  }
  const token = url.searchParams.get("pass");
  if (!token || !PASS_TOKEN.test(token)) return null;
  const at = url.pathname.lastIndexOf(SCREEN_PASS_PATH);
  if (at === -1) return null;
  const site = `${url.origin}${url.pathname.slice(0, at)}`.replace(/\/+$/, "");
  return `${site}/pass/${token}`;
}

/**
 * The QR modules as one SVG path (one 1×1 square per dark module), so the
 * component can paint it with brand variables instead of baked-in colours.
 * Synchronous: works in a Server Component and in the first client render.
 */
export function qrModulesPath(value: string): { size: number; d: string } {
  const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
  const { size, data } = qr.modules;
  let d = "";
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (data[row * size + col]) d += `M${col} ${row}h1v1h-1z`;
    }
  }
  return { size, d };
}

const TICKET_DAY = new Intl.DateTimeFormat("it-IT", { day: "2-digit", timeZone: "Europe/Rome" });
const TICKET_MONTH = new Intl.DateTimeFormat("it-IT", { month: "short", timeZone: "Europe/Rome" });

/** Day and short month for the ticket veil ("15", "MAG"), Europe/Rome. */
export function ticketDateParts(value: string | Date): { day: string; month: string } | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    day: TICKET_DAY.format(date),
    month: TICKET_MONTH.format(date).replace(".", "").toUpperCase(),
  };
}
