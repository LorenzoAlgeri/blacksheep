/**
 * F5 — a different vibration for each door outcome, so the person at the
 * door can feel the verdict without reading it. `navigator.vibrate` does not
 * exist on iOS Safari: there the call is skipped silently.
 */
export type DoorOutcome = "ok" | "already" | "unknown" | "invalid";

export const VIBRATION: Record<DoorOutcome, number[]> = {
  /** one short tap: in */
  ok: [40],
  /** two taps: seen before */
  already: [30, 60, 30],
  /** one long buzz: not on the list */
  unknown: [180],
  /** long-short: unreadable code */
  invalid: [120, 60, 40],
};

export function vibrateFor(outcome: DoorOutcome): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(VIBRATION[outcome]);
  } catch {
    // Some browsers throw when vibration is blocked by policy: the screen still says it.
  }
}
