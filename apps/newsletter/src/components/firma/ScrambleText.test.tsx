import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { ScrambleText } from "./ScrambleText";

function mockReducedMotion(reduced: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: q.includes("reduce") ? reduced : false,
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ScrambleText", () => {
  it("always exposes the final text to assistive tech", () => {
    mockReducedMotion(false);
    render(<ScrambleText text="CI SEI" />);
    expect(screen.getByText("CI SEI", { selector: ".sr-only" })).toBeInTheDocument();
  });

  it("settles on the final text once", () => {
    mockReducedMotion(false);
    const { container } = render(<ScrambleText text="CI SEI" />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(container.querySelector("[aria-hidden='true']")?.textContent).toBe("CI SEI");
  });

  it("shows the final text immediately with reduced motion", () => {
    mockReducedMotion(true);
    const { container } = render(<ScrambleText text="GIÀ DENTRO" />);
    expect(container.querySelector("[aria-hidden='true']")?.textContent).toBe("GIÀ DENTRO");
  });
});
