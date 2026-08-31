/**
 * The door app's outbox.
 *
 * Scans are decided locally and queued; the queue drains whenever the phone has
 * signal. Pure functions over a plain array so the behaviour is testable and the
 * storage layer (localStorage on the device) stays a dumb read/write.
 */

export type QueuedScan = {
  /** Raw signed token read from the QR. */
  token: string;
  /** When the guest actually walked in — not when the queue drained. */
  scannedAt: string;
};

export type ScanVerdict = {
  token: string;
  status: "ok" | "already" | "unknown" | "invalid";
  attendedAt?: string | null;
};

/** A whole night of scans fits well inside this; the cap is a runaway guard. */
export const MAX_QUEUE_LENGTH = 1000;

export function enqueueScan(queue: QueuedScan[], scan: QueuedScan): QueuedScan[] {
  // The camera fires several times a second on the same code while it is held
  // up: one guest, one queue entry. The server would collapse duplicates too,
  // but the door screen must not flash "ok" twice either.
  if (queue.some((entry) => entry.token === scan.token)) return queue;

  const next = [...queue, scan];
  return next.length > MAX_QUEUE_LENGTH ? next.slice(next.length - MAX_QUEUE_LENGTH) : next;
}

export function dropSyncedScans(queue: QueuedScan[], verdicts: ScanVerdict[]): QueuedScan[] {
  if (verdicts.length === 0) return queue;
  // Every verdict is final — including "invalid": re-sending a forged pass all
  // night would never start working.
  const answered = new Set(verdicts.map((verdict) => verdict.token));
  return queue.filter((entry) => !answered.has(entry.token));
}

export function summarizeQueue(queue: QueuedScan[]): { pending: number; oldest: string | null } {
  return { pending: queue.length, oldest: queue[0]?.scannedAt ?? null };
}
