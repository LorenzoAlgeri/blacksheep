import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { Sticker } from "./Sticker";

describe("Sticker (G2)", () => {
  it.each(["sheep", "every-monday", "in-list"] as const)(
    "draws the %s sticker with a die-cut border, hidden from assistive tech",
    (name) => {
      const { container } = render(<Sticker name={name} />);
      const svg = container.querySelector("svg")!;
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg.getAttribute("class")).toContain("bs-sticker");
      expect(container.querySelector("[data-sticker-cut]")).not.toBeNull();
    },
  );

  it("never uses hex colours", () => {
    const { container } = render(
      <>
        <Sticker name="sheep" />
        <Sticker name="every-monday" />
        <Sticker name="in-list" />
      </>,
    );
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
