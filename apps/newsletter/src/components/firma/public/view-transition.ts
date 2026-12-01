import { prefersReducedMotion } from "../once";

/**
 * F14 — from the card to the dialog without a jump: the clicked card's date
 * block morphs into the header of the «ENTRA IN LISTA» dialog.
 *
 * Native View Transitions only (no Next experimental flag, `next.config.ts`
 * stays untouched): feature-detected, skipped with reduced motion.
 * Reference: pixlpin.com/d/interactive-view-transition-demo-in-editorial-blog.
 */
export const EVENT_DATE_TRANSITION = "bs-event-date";

type StartViewTransition = (update: () => void | Promise<void>) => unknown;

/**
 * Runs `update` (which must render the dialog synchronously, e.g. with
 * `flushSync`) inside a view transition. Two elements with the same
 * `view-transition-name` abort a transition, so only the clicked card carries
 * the name for the old snapshot, and it drops it inside the update, leaving
 * the name to the dialog header in the new snapshot.
 */
export function openWithViewTransition(source: HTMLElement | null, update: () => void): void {
  const start = (document as Document & { startViewTransition?: StartViewTransition })
    .startViewTransition;
  if (!source || typeof start !== "function" || prefersReducedMotion()) {
    update();
    return;
  }

  // `[data-vt-source="true"]` carries `view-transition-name: bs-event-date`
  // in area-public.css (a data attribute, so no inline style to clean up).
  source.dataset.vtSource = "true";
  try {
    start.call(document, () => {
      delete source.dataset.vtSource;
      update();
    });
  } catch {
    delete source.dataset.vtSource;
    update();
  }
}
