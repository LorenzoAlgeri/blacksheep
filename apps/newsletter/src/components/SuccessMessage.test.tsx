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

  it("points to spam, where the confirmation often lands", () => {
    render(<SuccessMessage />);
    expect(screen.getByText(/spam o promozioni/i)).toBeInTheDocument();
  });

  it("does not mention the list when there is no event to join", () => {
    render(<SuccessMessage />);
    expect(screen.queryByRole("link", { name: /lista/i })).not.toBeInTheDocument();
  });

  it("says the newsletter is not the list, and links to it, when an event is open", () => {
    render(<SuccessMessage hasOpenEvents />);
    expect(screen.getByText(/questa è la newsletter/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /vai alla lista/i })).toHaveAttribute(
      "href",
      "#bs-list-heading",
    );
  });
});
