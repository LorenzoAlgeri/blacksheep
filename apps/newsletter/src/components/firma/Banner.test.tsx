import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { Banner, SkeletonRows } from "./Banner";

afterEach(cleanup);

describe("Banner", () => {
  it("is an alert for errors and runs its single action", () => {
    const onClick = vi.fn();
    render(
      <Banner tone="error" action={{ label: "Riprova", onClick }}>
        Lista non scaricata
      </Banner>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Lista non scaricata");
    fireEvent.click(screen.getByRole("button", { name: "Riprova" }));
    expect(onClick).toHaveBeenCalled();
  });

  it("is a polite status otherwise", () => {
    render(<Banner tone="info">Feature non abilitata</Banner>);
    expect(screen.getByRole("status")).toHaveAttribute("data-tone", "info");
  });
});

describe("SkeletonRows", () => {
  it("renders the requested rows inside a labelled status", () => {
    const { container } = render(<SkeletonRows rows={3} label="Caricamento iscritti" />);
    expect(screen.getByRole("status", { name: "Caricamento iscritti" })).toBeInTheDocument();
    expect(container.querySelectorAll(".firma-skeleton__row")).toHaveLength(3);
  });
});
