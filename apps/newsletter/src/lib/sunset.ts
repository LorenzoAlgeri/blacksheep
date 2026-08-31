/**
 * Sunset policy for unconfirmed subscribers.
 *
 * A pending address that never confirms is dead weight: it inflates the list,
 * it is a bounce/spam-rate risk under the Google & Yahoo bulk sender rules, and
 * the follow-up cron keeps mailing it up to three times. After the window below
 * it is marked 'expired' — never deleted, so the consent trail survives and the
 * person can opt in again from scratch.
 */

export const SUNSET_AFTER_DAYS = 14;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type SunsetCandidate = {
  status?: string | null;
  created_at?: string | null;
  /** Present on rows created after the GDPR columns landed; the real opt-in moment. */
  subscribed_at?: string | null;
};

/**
 * True when a subscriber is still unconfirmed and past the sunset window.
 * Anything that is not 'pending' — confirmed, unsubscribed, blocked, already
 * expired — is left alone. A row without a usable date is left alone too:
 * expiring on a guess would silently drop a real signup.
 */
export function isExpiredPending(subscriber: SunsetCandidate, now: Date = new Date()): boolean {
  if (subscriber.status !== "pending") return false;

  const raw = subscriber.subscribed_at ?? subscriber.created_at;
  if (!raw) return false;

  const signedUpAt = new Date(raw);
  if (Number.isNaN(signedUpAt.getTime())) return false;

  return now.getTime() - signedUpAt.getTime() > SUNSET_AFTER_DAYS * MS_PER_DAY;
}
