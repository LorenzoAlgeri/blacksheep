import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AsyncButton } from "./AsyncButton";

afterEach(cleanup);

const labels = { idle: "ISCRIVITI", pending: "ISCRIZIONE IN CORSO...", done: "CI SEI" };

describe("AsyncButton", () => {
  it("shows the idle label and stays enabled", () => {
    render(<AsyncButton state="idle" labels={labels} />);
    const button = screen.getByRole("button", { name: "ISCRIVITI" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("data-state", "idle");
  });

  it("shows the pending label, is busy and disabled", () => {
    render(<AsyncButton state="pending" labels={labels} />);
    const button = screen.getByRole("button", { name: "ISCRIZIONE IN CORSO..." });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("shows the done label", () => {
    render(<AsyncButton state="done" labels={labels} />);
    expect(screen.getByRole("button", { name: "CI SEI" })).toHaveAttribute("data-state", "done");
  });

  it("reserves the width of every label so the layout never jumps", () => {
    const { container } = render(<AsyncButton state="idle" labels={labels} />);
    // All three labels are rendered in the same grid cell; only one is visible.
    const ghosts = container.querySelectorAll("[data-firma-label]");
    expect(ghosts).toHaveLength(3);
    const hidden = Array.from(ghosts).filter((el) => el.getAttribute("aria-hidden") === "true");
    expect(hidden).toHaveLength(2);
  });

  it("falls back to the idle label when done is missing", () => {
    render(<AsyncButton state="done" labels={{ idle: "Salva", pending: "Salvo..." }} />);
    expect(screen.getByRole("button", { name: "Salva" })).toBeInTheDocument();
  });
});
