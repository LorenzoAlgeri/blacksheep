import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { StatusBadge } from "./StatusBadge";

afterEach(cleanup);

describe("StatusBadge", () => {
  it.each([
    ["confirmed", "Confermato"],
    ["pending", "In attesa"],
    ["blocked", "Bloccato"],
    ["expired", "Scaduto"],
    ["draft", "Bozza"],
    ["published", "Pubblicato"],
    ["archived", "Archiviato"],
    ["scheduled", "Programmata"],
    ["sent", "Inviata"],
  ] as const)("renders %s with its Italian label and an icon", (status, label) => {
    const { container } = render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).toHaveAttribute("data-status", status);
  });

  it("accepts a custom label", () => {
    render(<StatusBadge status="published" label="Online" />);
    expect(screen.getByText("Online")).toBeInTheDocument();
  });
});
