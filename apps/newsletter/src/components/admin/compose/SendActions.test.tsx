import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { SendActions } from "./SendActions";

beforeEach(() => {
  vi.useFakeTimers();
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  }
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const base = {
  sending: false,
  canSend: true,
  showSchedule: false,
  canSchedule: true,
  subscriberCount: 2670,
  onSend: vi.fn(),
  onSchedule: vi.fn(),
};

describe("SendActions", () => {
  it("sending to everyone needs a hold (F2): a click alone does not send", () => {
    const onSend = vi.fn();
    render(<SendActions {...base} deliveryTarget="all" onSend={onSend} />);
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.click(button);
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(onSend).toHaveBeenCalledWith(true);
    expect(button).toHaveAccessibleDescription(/2\.670 iscritti/);
  });

  it("a test send is a normal three-state button that still asks confirmation", () => {
    const onSend = vi.fn();
    const { rerender } = render(<SendActions {...base} deliveryTarget="fixed" onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: "INVIA TEST NEWSLETTER" }));
    expect(onSend).toHaveBeenCalledWith(false);
    rerender(<SendActions {...base} deliveryTarget="fixed" onSend={onSend} sending />);
    expect(screen.getByRole("button", { name: "INVIO IN CORSO..." })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("scheduling uses the three-state button", () => {
    const onSchedule = vi.fn();
    render(<SendActions {...base} deliveryTarget="all" showSchedule onSchedule={onSchedule} />);
    fireEvent.click(screen.getByRole("button", { name: "PROGRAMMA" }));
    expect(onSchedule).toHaveBeenCalled();
  });

  it("is disabled when the newsletter cannot be sent", () => {
    render(<SendActions {...base} deliveryTarget="all" canSend={false} />);
    expect(screen.getByRole("button", { name: /INVIA NEWSLETTER/ })).toBeDisabled();
  });
});
