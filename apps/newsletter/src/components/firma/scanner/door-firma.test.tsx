import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { DoorSeal } from "./DoorSeal";
import { SyncChip } from "./SyncChip";
import { ReadyChecklist } from "./ReadyChecklist";
import { vibrateFor, VIBRATION } from "./door-feedback";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("vibrateFor", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "vibrate", { value: vi.fn(() => true), configurable: true });
  });

  it("uses a different pattern for each outcome", () => {
    const patterns = new Set(
      (["ok", "already", "unknown", "invalid"] as const).map((s) => JSON.stringify(VIBRATION[s])),
    );
    expect(patterns.size).toBe(4);
  });

  it("calls navigator.vibrate with the outcome pattern", () => {
    vibrateFor("ok");
    expect(navigator.vibrate).toHaveBeenCalledWith(VIBRATION.ok);
  });

  it("is silent where vibrate does not exist (iOS Safari)", () => {
    Object.defineProperty(navigator, "vibrate", { value: undefined, configurable: true });
    expect(() => vibrateFor("unknown")).not.toThrow();
  });
});

describe("DoorSeal", () => {
  it("renders the scalloped seal with a check for ENTRA, hidden from AT", () => {
    const { container } = render(<DoorSeal status="ok" scanKey={1} />);
    const seal = container.querySelector("[data-seal='ok']");
    expect(seal).toBeInTheDocument();
    expect(seal).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("[data-seal-edge]")).toBeInTheDocument();
  });

  it("renders a distinct mark for the other outcomes", () => {
    const { container, rerender } = render(<DoorSeal status="already" scanKey={2} />);
    expect(container.querySelector("[data-seal='already']")).toBeInTheDocument();
    rerender(<DoorSeal status="unknown" scanKey={3} />);
    expect(container.querySelector("[data-seal='unknown']")).toBeInTheDocument();
  });

  it("renders nothing before the first scan", () => {
    const { container } = render(<DoorSeal status={null} scanKey={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("SyncChip", () => {
  it("shows how many scans wait to be sent", () => {
    render(<SyncChip pending={3} />);
    expect(screen.getByText("3 da sincronizzare")).toBeInTheDocument();
  });

  it("says Sincronizzato for a moment when the queue empties, then disappears", () => {
    vi.useFakeTimers();
    const { rerender } = render(<SyncChip pending={1} />);
    rerender(<SyncChip pending={0} />);
    expect(screen.getByText("Sincronizzato")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(screen.queryByText("Sincronizzato")).not.toBeInTheDocument();
  });

  it("shows nothing when the queue was always empty", () => {
    const { container } = render(<SyncChip pending={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ReadyChecklist", () => {
  const checks = [
    { key: "list", label: "Lista scaricata", done: true },
    { key: "camera", label: "Fotocamera ok", done: false },
    { key: "offline", label: "Modalità offline ok", done: true },
    { key: "queue", label: "Coda vuota", done: true },
  ];

  it("summarises progress in a pill that expands into the list", () => {
    render(<ReadyChecklist checks={checks} />);
    const pill = screen.getByRole("button", { name: /Pronti per la porta.*3 su 4/ });
    expect(pill).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(pill);
    expect(pill).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Fotocamera ok").closest("li")).toHaveAttribute("data-done", "false");
    expect(screen.getByText("Lista scaricata").closest("li")).toHaveAttribute("data-done", "true");
  });

  it("marks itself complete when every check is done", () => {
    render(<ReadyChecklist checks={checks.map((c) => ({ ...c, done: true }))} />);
    expect(screen.getByRole("button", { name: /Pronti per la porta.*4 su 4/ })).toHaveAttribute(
      "data-complete",
      "true",
    );
  });
});
