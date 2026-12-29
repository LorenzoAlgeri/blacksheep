import { createHmac, timingSafeEqual } from "crypto";

/**
 * Check-in pass tokens.
 *
 * The QR printed on a guest's pass must survive being screenshotted and passed
 * around, so the token is signed: the door app can tell a real pass from an
 * invented one without a network round-trip, and a guest cannot mint a pass for
 * a registration that does not exist.
 *
 * Format: `BS1.<payload>.<signature>`
 *   payload   = the registration uuid, raw bytes, base64url  (22 chars)
 *   signature = first 12 bytes of HMAC-SHA256(payload), base64url (16 chars)
 *
 * ~45 characters total, which keeps the QR sparse enough to scan from a dim
 * phone screen in a club. Truncating the HMAC to 96 bits is deliberate: it is
 * far beyond guessable for a one-night door check, and every byte saved makes
 * the QR easier to read.
 *
 * The token identifies a registration, nothing more. Whether that registration
 * may enter — right event, not already scanned — is decided by the door app
 * against the guest list it downloaded, and re-checked server-side on sync.
 */

const VERSION = "BS1";
const SIGNATURE_BYTES = 12;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CheckinTokenResult =
  | { valid: true; registrationId: string }
  | { valid: false; reason: "malformed" | "bad_signature" };

export function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

export function uuidToBuffer(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

export function bufferToUuid(buf: Buffer): string {
  const hex = buf.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

function sign(payload: string, secret: string): string {
  return toBase64Url(
    createHmac("sha256", secret)
      .update(`${VERSION}.${payload}`)
      .digest()
      .subarray(0, SIGNATURE_BYTES),
  );
}

export function signCheckinToken(registrationId: string, secret: string): string {
  if (!UUID_RE.test(registrationId)) {
    throw new Error("signCheckinToken: registrationId must be a uuid");
  }
  if (!secret) {
    // An empty secret would sign every pass with a value an attacker also has.
    throw new Error("signCheckinToken: missing signing secret");
  }

  const payload = toBase64Url(uuidToBuffer(registrationId));
  return `${VERSION}.${payload}.${sign(payload, secret)}`;
}

export function verifyCheckinToken(token: string, secret: string): CheckinTokenResult {
  if (!token || !secret) return { valid: false, reason: "malformed" };

  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, reason: "malformed" };

  const [version, payload, signature] = parts;
  if (version !== VERSION) return { valid: false, reason: "malformed" };
  if (!/^[A-Za-z0-9_-]{22}$/.test(payload)) return { valid: false, reason: "malformed" };
  if (!/^[A-Za-z0-9_-]{16}$/.test(signature)) return { valid: false, reason: "malformed" };

  const expected = Buffer.from(sign(payload, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { valid: false, reason: "bad_signature" };
  }

  const raw = fromBase64Url(payload);
  if (raw.length !== 16) return { valid: false, reason: "malformed" };

  return { valid: true, registrationId: bufferToUuid(raw) };
}

/** Public page a guest lands on if they scan their own pass out of curiosity. */
export function buildPassUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/pass/${token}`;
}

/**
 * What the door app got from the camera: either the pass URL or, depending on
 * the scanner, the raw token. Returns null when it is somebody else's QR.
 */
export function extractScannedToken(scanned: string): string | null {
  const trimmed = scanned.trim();
  if (!trimmed) return null;

  const tokenPattern = /BS1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{16}/;
  const match = trimmed.match(tokenPattern);
  if (!match) return null;

  // Only accept a bare token or a token sitting in a /pass/ path — a token
  // pasted inside an unrelated URL is not a pass we issued.
  if (trimmed === match[0]) return match[0];
  if (trimmed.includes(`/pass/${match[0]}`)) return match[0];

  return null;
}
