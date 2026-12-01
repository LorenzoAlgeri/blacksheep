import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { DissolveRow } from "./DissolveRow";

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  sessionStorage.clear();
  setReducedMotion(false);
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DissolveRow (F15)", () => {
  it("is decorative and ends gone after ~700 ms (falls back to a fade without canvas)", () => {
    const { container } = render(<DissolveRow text="NEWSLETTER" onceKey="u:1" />);
    const row = container.querySelector<HTMLElement>("[data-dissolve]")!;
    expect(row).toHaveAttribute("aria-hidden", "true");
    expect(row.dataset.state).toBe("fade");
    act(() => vi.advanceTimersByTime(800));
    expect(row.dataset.state).toBe("gone");
  });

  it("uses a plain fade with reduced motion", () => {
    setReducedMotion(true);
    const { container } = render(<DissolveRow text="NEWSLETTER" onceKey="u:2" />);
    expect(container.querySelector<HTMLElement>("[data-dissolve]")!.dataset.state).toBe("fade");
  });

  it("plays only once: a reload shows it already gone", () => {
    const first = render(<DissolveRow text="NEWSLETTER" onceKey="u:3" />);
    first.unmount();
    const second = render(<DissolveRow text="NEWSLETTER" onceKey="u:3" />);
    expect(second.container.querySelector<HTMLElement>("[data-dissolve]")!.dataset.state).toBe(
      "gone",
    );
  });
});
