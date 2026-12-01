import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { RollingNumber } from "./RollingNumber";

afterEach(cleanup);

describe("RollingNumber", () => {
  it("exposes the formatted value to assistive tech", () => {
    render(<RollingNumber value={2670} />);
    expect(screen.getByText("2.670", { selector: ".sr-only" })).toBeInTheDocument();
  });

  it("does not animate on first render (no count from zero)", () => {
    const { container } = render(<RollingNumber value={143} />);
    expect(container.querySelector("[data-rolling]")).toHaveAttribute("data-rolling", "idle");
  });

  it("marks the digits as rolling when the value changes, with a direction", () => {
    const { container, rerender } = render(<RollingNumber value={143} />);
    rerender(<RollingNumber value={144} />);
    const root = container.querySelector("[data-rolling]");
    expect(root).toHaveAttribute("data-rolling", "up");
    expect(screen.getByText("144", { selector: ".sr-only" })).toBeInTheDocument();
    rerender(<RollingNumber value={12} />);
    expect(container.querySelector("[data-rolling]")).toHaveAttribute("data-rolling", "down");
  });

  it("renders one column per visible character", () => {
    const { container } = render(<RollingNumber value={2670} />);
    // "2.670" → 5 characters, separators included
    expect(container.querySelectorAll("[data-digit]")).toHaveLength(5);
  });
});
