import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { SheepRain, SHEEP_RAIN_TOTAL_MS } from "./SheepRain";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  localStorage.clear();
  setReducedMotion(false);
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SheepRain (F8)", () => {
  it("rains brand sheep once, decorative and click-through, then clears itself", () => {
    const { container } = render(<SheepRain onceKey="confirm:abc" />);
    act(() => vi.advanceTimersByTime(0));
    const layer = container.querySelector<HTMLElement>("[data-sheep-rain]")!;
    expect(layer).toHaveAttribute("aria-hidden", "true");
    expect(layer.className).toContain("bs-sheep-rain");
    expect(layer.querySelectorAll("[data-sheep]").length).toBeGreaterThan(8);

    act(() => vi.advanceTimersByTime(SHEEP_RAIN_TOTAL_MS + 100));
    expect(container.querySelector("[data-sheep-rain]")).toBeNull();
  });

  it("lasts at most 1.2 s", () => {
    expect(SHEEP_RAIN_TOTAL_MS).toBeLessThanOrEqual(1200);
  });

  it("does not rain twice for the same confirmation", () => {
    const first = render(<SheepRain onceKey="confirm:abc" />);
    act(() => vi.advanceTimersByTime(0));
    first.unmount();
    const second = render(<SheepRain onceKey="confirm:abc" />);
    act(() => vi.advanceTimersByTime(0));
    expect(second.container.querySelector("[data-sheep-rain]")).toBeNull();
  });

  it("does nothing with reduced motion", () => {
    setReducedMotion(true);
    const { container } = render(<SheepRain onceKey="confirm:xyz" />);
    act(() => vi.advanceTimersByTime(0));
    expect(container.querySelector("[data-sheep-rain]")).toBeNull();
  });
});
