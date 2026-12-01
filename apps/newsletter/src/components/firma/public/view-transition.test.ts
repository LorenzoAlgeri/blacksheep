import { describe, it, expect, afterEach, vi } from "vitest";
import { openWithViewTransition, EVENT_DATE_TRANSITION } from "./view-transition";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

// Loose on purpose: lib.dom already types startViewTransition, the tests stub it.
type DocWithVT = { startViewTransition?: unknown };

afterEach(() => {
  delete (document as unknown as DocWithVT).startViewTransition;
});

describe("openWithViewTransition (F14)", () => {
  it("just updates when the browser has no View Transitions", () => {
    setReducedMotion(false);
    const update = vi.fn();
    openWithViewTransition(document.createElement("div"), update);
    expect(update).toHaveBeenCalledOnce();
  });

  it("just updates with reduced motion, even when supported", () => {
    setReducedMotion(true);
    const start = vi.fn();
    (document as unknown as DocWithVT).startViewTransition = start;
    const update = vi.fn();
    openWithViewTransition(document.createElement("div"), update);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledOnce();
  });

  it("names only the clicked date block for the old snapshot, then hands the name to the dialog", () => {
    setReducedMotion(false);
    const source = document.createElement("div");
    let nameDuringCapture = "";
    let nameInsideUpdate = "x";
    (document as unknown as DocWithVT).startViewTransition = vi.fn((cb: () => void) => {
      nameDuringCapture = source.dataset.vtSource ?? "";
      cb();
      return {
        finished: Promise.resolve(),
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
      };
    });
    const update = vi.fn(() => {
      nameInsideUpdate = source.dataset.vtSource ?? "";
    });
    openWithViewTransition(source, update);
    expect(nameDuringCapture).toBe("true");
    expect(EVENT_DATE_TRANSITION).toBe("bs-event-date");
    expect(nameInsideUpdate).toBe("");
    expect(update).toHaveBeenCalledOnce();
  });

  it("falls back to a plain update when there is no source element", () => {
    setReducedMotion(false);
    const start = vi.fn();
    (document as unknown as DocWithVT).startViewTransition = start;
    const update = vi.fn();
    openWithViewTransition(null, update);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledOnce();
  });
});
