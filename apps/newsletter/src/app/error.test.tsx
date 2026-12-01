import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RootError from "./error";

describe("RootError (B12 + G3)", () => {
  it("offers a retry and a clear way back to the landing, with the brand illustration", () => {
    const reset = vi.fn();
    const { container } = render(<RootError error={new Error("boom")} reset={reset} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/errore/i);
    fireEvent.click(screen.getByRole("button", { name: /riprova/i }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: /torna alla home/i })).toHaveAttribute("href", "/");
    expect(container.querySelector('[data-illustration="lost"]')).not.toBeNull();
  });
});
