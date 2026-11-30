import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { SlidingTabs } from "./SlidingTabs";

afterEach(cleanup);

const items = [
  { key: "confirmed", label: "Confermati", count: 2670 },
  { key: "pending", label: "Pending", count: 115 },
  { key: "blocked", label: "Bloccati" },
];

describe("SlidingTabs", () => {
  it("renders a tablist with the active tab selected", () => {
    render(
      <SlidingTabs
        id="subs"
        label="Stato iscritti"
        items={items}
        active="pending"
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole("tablist", { name: "Stato iscritti" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Pending/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Confermati/ })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("renders the indicator only inside the active tab", () => {
    const { container } = render(
      <SlidingTabs id="subs" label="Stato" items={items} active="confirmed" onChange={() => {}} />,
    );
    const indicators = container.querySelectorAll("[data-tab-indicator]");
    expect(indicators).toHaveLength(1);
    expect(screen.getByRole("tab", { name: /Confermati/ })).toContainElement(
      indicators[0] as HTMLElement,
    );
  });

  it("calls onChange on click", () => {
    const onChange = vi.fn();
    render(
      <SlidingTabs id="subs" label="Stato" items={items} active="confirmed" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Bloccati/ }));
    expect(onChange).toHaveBeenCalledWith("blocked");
  });

  it("moves with the arrow keys", () => {
    const onChange = vi.fn();
    render(
      <SlidingTabs id="subs" label="Stato" items={items} active="confirmed" onChange={onChange} />,
    );
    fireEvent.keyDown(screen.getByRole("tab", { name: /Confermati/ }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("pending");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Confermati/ }), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenCalledWith("blocked");
  });

  it("can render links for navigation with aria-current", () => {
    render(
      <SlidingTabs
        id="nav"
        label="Admin"
        variant="nav"
        items={[
          { key: "/admin", label: "Iscritti", href: "/admin" },
          { key: "/admin/events", label: "Eventi", href: "/admin/events" },
        ]}
        active="/admin/events"
      />,
    );
    expect(screen.getByRole("navigation", { name: "Admin" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Eventi" })).toHaveAttribute("aria-current", "page");
  });
});
