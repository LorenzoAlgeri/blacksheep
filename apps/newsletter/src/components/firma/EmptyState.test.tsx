import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { EmptyState } from "./EmptyState";

afterEach(cleanup);

describe("EmptyState", () => {
  it("shows index, title and a single action", () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        index="00"
        title="Nessun evento"
        description="Crea la prima serata."
        action={{ label: "Crea il primo evento", onClick: onAction }}
      />,
    );
    expect(screen.getByText("00")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Nessun evento" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Crea il primo evento" }));
    expect(onAction).toHaveBeenCalled();
  });

  it("renders the action as a link when href is given", () => {
    render(
      <EmptyState title="Vuoto" action={{ label: "Vai", href: "/newsletter/admin/events/new" }} />,
    );
    expect(screen.getByRole("link", { name: "Vai" })).toHaveAttribute(
      "href",
      "/newsletter/admin/events/new",
    );
  });

  it("shows an illustration that is hidden from assistive tech", () => {
    const { container } = render(<EmptyState title="Vuoto" illustration="sleeping-sheep" />);
    expect(container.querySelector("[data-illustration='sleeping-sheep']")).toBeInTheDocument();
  });
});
