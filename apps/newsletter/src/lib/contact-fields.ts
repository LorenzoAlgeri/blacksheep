/**
 * Normalization of the two contact fields added in Fase 0: phone and Instagram
 * handle.
 *
 * Both are stored normalized so that a contact can be matched across channels
 * (email / phone / IG) later on. Phone is kept in E.164-ish form because that
 * is what the WhatsApp Business API expects; a number without an international
 * prefix is assumed Italian (+39), which is true for essentially every walk-in
 * of a Milan club night.
 */

/** Digits allowed in E.164: max 15, and no sane number is shorter than 8. */
const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/**
 * Returns the number in `+<countrycode><digits>` form, or null when the input
 * cannot be a phone number. Separators (spaces, dashes, dots, slashes, round
 * brackets) are stripped; a leading `00` is converted to `+`.
 */
export function normalizePhone(raw: string): string | null {
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject anything that is not a plausible phone character before parsing.
  if (!/^[+()\d\s.\-/]+$/.test(trimmed)) return null;

  let rest = trimmed;
  let international = false;

  if (rest.startsWith("+")) {
    international = true;
    rest = rest.slice(1);
  }
  // A '+' anywhere else means the input is malformed (e.g. "333+1234567").
  if (rest.includes("+")) return null;

  let digits = rest.replace(/\D/g, "");
  if (!digits) return null;

  if (!international && digits.startsWith("00")) {
    international = true;
    digits = digits.slice(2);
  }

  // Domestic format: assume Italy. The landline leading zero is preserved
  // on purpose — it is part of the national number as people write it.
  if (!international) digits = `39${digits}`;

  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) return null;

  return `+${digits}`;
}

/**
 * Returns the bare handle (no @, no URL, lowercase), or null when the input is
 * not a valid Instagram username. Accepts what people actually paste: "@nome",
 * "instagram.com/nome", a full profile URL with share parameters.
 *
 * The handle is NOT verified against Instagram — it is enrichment data, never
 * an identity check.
 */
export function normalizeInstagramHandle(raw: string): string | null {
  if (typeof raw !== "string") return null;

  let value = raw.trim().toLowerCase();
  if (!value) return null;

  const fromUrl = value.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)/);
  if (fromUrl) value = fromUrl[1];

  if (value.startsWith("@")) value = value.slice(1);
  value = value.replace(/\/+$/, "");

  // Instagram usernames: letters, digits, dot, underscore, max 30 chars.
  if (!/^[a-z0-9._]{1,30}$/.test(value)) return null;

  return value;
}
