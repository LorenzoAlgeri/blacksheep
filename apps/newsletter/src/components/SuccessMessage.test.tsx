import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SuccessMessage } from "./SuccessMessage";

describe("SuccessMessage", () => {
  it("renders the confirmation heading", () => {
    render(<SuccessMessage />);
    expect(screen.getByText("CI SEI")).toBeInTheDocument();
  });

  it("renders the email confirmation instructions", () => {
    render(<SuccessMessage />);
    expect(screen.getByText(/controlla la tua email/i)).toBeInTheDocument();
  });
});

describe("SuccessMessage — F7", () => {
  it("decodes «CI SEI» once, with the final text always available to screen readers", () => {
    const { container } = render(<SuccessMessage />);
    expect(container.querySelector(".firma-scramble")).not.toBeNull();
    expect(container.querySelector(".sr-only")).toHaveTextContent("CI SEI");
  });
});
