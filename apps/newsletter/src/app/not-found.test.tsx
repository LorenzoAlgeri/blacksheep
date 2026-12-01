import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "./not-found";

describe("NotFound (B12 + G4)", () => {
  it("keeps the brand, a clear way back to the landing and the sleeping sheep", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "404" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /torna alla home/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: /sveglia la pecora/i })).toBeInTheDocument();
  });
});
