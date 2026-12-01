import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { PaperPlane } from "./PaperPlane";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PaperPlane (F3)", () => {
  it("plays once for a send id, hidden from AT, and calls onDone at the end", () => {
    const onDone = vi.fn();
    const { container } = render(<PaperPlane playKey="send-1" onDone={onDone} />);
    expect(container.querySelector(".firma-plane")).toHaveAttribute("aria-hidden", "true");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".firma-plane")).toBeNull();
  });

  it("renders nothing without a play key", () => {
    const { container } = render(<PaperPlane playKey={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
