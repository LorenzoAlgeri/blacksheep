import { createHmac, timingSafeEqual } from "crypto";
import { UUID_RE, bufferToUuid, fromBase64Url, toBase64Url, uuidToBuffer } from "@/lib/qr-token";

/**
 * Door links: scanning access for one night, without the admin password.
 *
 * Format: `DP1.<event>.<expiry>.<signature>`
 *   event     = the event uuid, raw bytes, base64url   (22 chars)
 *   expiry    = unix seconds, base36
 *   signature = HMAC-SHA256 over the three parts before it (43 chars)
 *
 * Unlike a pass, this one opens a guest list, so the HMAC is not truncated. The
 * signed text starts with "DP1", a pass with "BS1": the same secret signs both
 * and neither can stand in for the other.
 *
 * There is no database row behind a link, so it cannot be revoked on its own.
 * Archiving the event closes every link of that night (see lib/door-access).
 */

const VERSION = "DP1";

export type DoorTokenResult =
  | { valid: true; eventId: string; expiresAt: Date }
  | { valid: false; reason: "malformed" | "bad_signature" }
  | { valid: false; reason: "expired"; eventId: string };

function sign(signed: string, secret: string): string {
  return toBase64Url(createHmac("sha256", secret).update(signed).digest());
}

export function signDoorToken(
  { eventId, expiresAt }: { eventId: string; expiresAt: Date },
  secret: string,
): string {
  if (!UUID_RE.test(eventId)) throw new Error("signDoorToken: eventId must be a uuid");
  if (Number.isNaN(expiresAt.getTime())) throw new Error("signDoorToken: invalid expiry");
  // An empty secret would sign every link with a value an attacker also has.
  if (!secret) throw new Error("signDoorToken: missing signing secret");

  const expiry = Math.floor(expiresAt.getTime() / 1000).toString(36);
  const signed = `${VERSION}.${toBase64Url(uuidToBuffer(eventId))}.${expiry}`;
  return `${signed}.${sign(signed, secret)}`;
}

export function verifyDoorToken(
  token: string,
  secret: string,
  now: Date = new Date(),
): DoorTokenResult {
  const match = /^(DP1\.([A-Za-z0-9_-]{22})\.([0-9a-z]{1,9}))\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || !secret) return { valid: false, reason: "malformed" };

  const [, signed, event, expiry, signature] = match;
  const expected = Buffer.from(sign(signed, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { valid: false, reason: "bad_signature" };
  }

  // Only past this point is anything in the token worth believing.
  const eventId = bufferToUuid(fromBase64Url(event));
  const expiresAt = new Date(parseInt(expiry, 36) * 1000);
  if (now.getTime() >= expiresAt.getTime()) return { valid: false, reason: "expired", eventId };
  return { valid: true, eventId, expiresAt };
}
