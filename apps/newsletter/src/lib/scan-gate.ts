/**
 * Debounce for the door camera.
 *
 * The detector reports the same QR on every frame for as long as it stays in
 * view. Without this, the first read lets the guest in and the next read of the
 * very same code reports "already inside" over the green screen. Each sighting
 * extends the hold, so a code held steadily in front of the lens is one scan;
 * it only counts again after it has been out of view for `releaseGapMs`.
 *
 * `release()` is for a verdict that was only provisional (a code "not on the
 * list" while the list was out of date): the code still in view is read again.
 */
export function createScanGate(releaseGapMs = 1500) {
  let last: { key: string; seenAt: number } | null = null;
  return {
    accept(key: string, now: number): boolean {
      const held = last !== null && last.key === key && now - last.seenAt < releaseGapMs;
      last = { key, seenAt: now };
      return !held;
    },
    release(): void {
      last = null;
    },
  };
}
