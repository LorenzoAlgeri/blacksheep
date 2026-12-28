/**
 * Inline retry for a single transactional email.
 *
 * Retries only what can plausibly succeed a moment later: a 429, a 5xx, or a
 * network failure. A 4xx (validation, bad key, ...) would fail identically, so
 * it is returned at once.
 *
 * A 5xx or a dropped connection can still follow a delivered message, so the
 * caller MUST make `send` idempotent (Resend `idempotencyKey`, identical for
 * every attempt of the same logical email). Without that, a retry can duplicate.
 */

export interface SendError {
  statusCode?: number | null;
  name?: string;
  message?: string;
}

export interface SendWithRetryResult {
  /** Last error seen, or null when an attempt went through. */
  error: SendError | null;
  /** How many times `send` was invoked. */
  attempts: number;
}

// Two retries after the first attempt. The route is waiting on this, so the
// total back-off stays near a second.
const DEFAULT_DELAYS_MS: readonly number[] = [300, 900];

// A 429 that waiting cannot fix: a quota does not refill within a second.
const NON_TRANSIENT_429 = new Set(["daily_quota_exceeded", "monthly_quota_exceeded"]);

/**
 * How often the same person can be sent the same email on request. Enforced
 * through the idempotency key, so Resend drops the duplicates and the cap holds
 * across serverless instances, where an in-memory limiter does not.
 */
export const SEND_WINDOW_MS = 10 * 60_000;

/** Number of the current window, to be appended to an idempotency key. */
export function sendWindow(now: number = Date.now()): number {
  return Math.floor(now / SEND_WINDOW_MS);
}

/**
 * Resend answers 409 when a key was already used (or is being used right now):
 * that email is out, so for the caller it is not a failure.
 */
export function isDuplicateSend({ name }: SendError): boolean {
  return name === "invalid_idempotent_request" || name === "concurrent_idempotent_requests";
}

function isRetryable({ statusCode, name }: SendError): boolean {
  // The Resend SDK reports a failed fetch (DNS, reset, timeout) with no status.
  if (statusCode == null) return true;
  if (statusCode === 429) return !(name && NON_TRANSIENT_429.has(name));
  return statusCode >= 500 && statusCode <= 599;
}

export async function sendWithRetry(
  send: () => Promise<{ error: SendError | null }>,
  opts: { delaysMs?: readonly number[] } = {},
): Promise<SendWithRetryResult> {
  const delays = opts.delaysMs ?? DEFAULT_DELAYS_MS;

  for (let attempt = 0; ; attempt++) {
    let error: SendError | null;
    try {
      ({ error } = await send());
    } catch (err) {
      // Folded into a result so a mail failure can never undo a registration.
      error = {
        statusCode: null,
        name: "network_error",
        message: err instanceof Error ? err.message : String(err),
      };
    }

    if (!error) return { error: null, attempts: attempt + 1 };
    if (attempt >= delays.length || !isRetryable(error)) {
      return { error, attempts: attempt + 1 };
    }
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
  }
}
