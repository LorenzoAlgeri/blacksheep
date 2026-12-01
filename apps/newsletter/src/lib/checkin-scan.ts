import { extractScannedToken } from "./qr-token";

/**
 * Offline matching for the door app.
 *
 * In a club there is no usable network, so the phone at the door downloads the
 * guest list for the event before the doors open and decides locally. It never
 * verifies the HMAC — the signing secret must not leave the server — it simply
 * checks that the scanned token is one of the tokens the server issued for THIS
 * event. Forging a pass would mean guessing a token that is already on the list,
 * and every scan is re-verified server-side when the queue syncs.
 */

export type GuestEntry = {
  registrationId: string;
  /** The signed token printed in this guest's QR. */
  token: string;
  name: string | null;
  gender: string | null;
  /**
   * Shown in the door panel to tell a real guest from someone holding a
   * forwarded screenshot. It travels with the list because the phone at the
   * door has no network.
   */
  email: string | null;
  /** Nights this person signed up for, across all events. null = not counted. */
  registrationsCount: number | null;
  /** Nights this person actually walked in, across all events. null = not counted. */
  attendanceCount: number | null;
  /** ISO timestamp if the guest was already marked present before the list was downloaded. */
  attendedAt: string | null;
};

export type ScanResult =
  | { status: "ok"; guest: GuestEntry }
  | { status: "already"; guest: GuestEntry; attendedAt: string | null }
  | { status: "unknown"; guest?: undefined }
  | { status: "invalid"; guest?: undefined };

export type GuestIndex = Map<string, GuestEntry>;

export function buildGuestIndex(entries: GuestEntry[]): GuestIndex {
  return new Map(entries.map((entry) => [entry.token, entry]));
}

/**
 * @param scanned      raw string from the camera (pass URL or bare token)
 * @param index        guest list downloaded for this event
 * @param scannedNow   registration ids already let in during this shift, so a
 *                     second scan is caught even before the queue syncs
 */
export function matchScan(scanned: string, index: GuestIndex, scannedNow: Set<string>): ScanResult {
  const token = extractScannedToken(scanned);
  if (!token) return { status: "invalid" };

  const guest = index.get(token);
  // A well-formed pass that is not on this list belongs to another event (or to
  // a registration cancelled after the download): not a fake, just not welcome
  // here — the door needs to tell the two apart.
  if (!guest) return { status: "unknown" };

  if (guest.attendedAt) return { status: "already", guest, attendedAt: guest.attendedAt };
  if (scannedNow.has(guest.registrationId)) {
    return { status: "already", guest, attendedAt: null };
  }

  return { status: "ok", guest };
}
