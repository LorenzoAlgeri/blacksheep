import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { HoldToConfirm } from "./HoldToConfirm";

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

function setup(onConfirm = vi.fn()) {
  render(
    <HoldToConfirm
      label="INVIA NEWSLETTER"
      holdLabel="Tieni premuto per inviare a 2.670 iscritti"
      confirmTitle="Inviare a tutti?"
      confirmText="La newsletter parte per 2.670 iscritti. Non si annulla."
      onConfirm={onConfirm}
    />,
  );
  return onConfirm;
}

describe("HoldToConfirm", () => {
  it("confirms after the full hold with the pointer", () => {
    const onConfirm = setup();
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("does nothing when released early", () => {
    const onConfirm = setup();
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(button);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("cancels when the pointer leaves the button", () => {
    const onConfirm = setup();
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.pointerDown(button);
    fireEvent.pointerLeave(button);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("works holding Space from the keyboard", () => {
    const onConfirm = setup();
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.keyDown(button, { key: " " });
    fireEvent.keyDown(button, { key: " ", repeat: true });
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("a plain click does not send but explains the hold", () => {
    const onConfirm = setup();
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(button).toHaveAccessibleDescription(/Tieni premuto per inviare/);
  });

  it("offers a confirm dialog as an alternative to holding", () => {
    const onConfirm = setup();
    fireEvent.click(screen.getByRole("button", { name: /conferma con una finestra/i }));
    expect(screen.getByText("Inviare a tutti?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Conferma invio" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("is inert when disabled", () => {
    const onConfirm = vi.fn();
    render(
      <HoldToConfirm
        label="INVIA NEWSLETTER"
        holdLabel="Tieni premuto"
        confirmTitle="t"
        confirmText="x"
        onConfirm={onConfirm}
        disabled
      />,
    );
    const button = screen.getByRole("button", { name: /INVIA NEWSLETTER/ });
    fireEvent.pointerDown(button);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
