import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PhoneRequiredDialog } from "./PhoneRequiredDialog";

// jsdom has no <dialog> implementation — same shim the other dialog suites use.
beforeEach(() => {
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
});

describe("PhoneRequiredDialog", () => {
  it("asks for a phone number", () => {
    render(<PhoneRequiredDialog open onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText(/telefono/i)).toBeInTheDocument();
  });

  it("blocks submit while the phone is empty", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /continua/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("rejects a number that cannot be a phone", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/telefono/i), "123");
    await user.click(screen.getByRole("button", { name: /continua/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/numero/i);
  });

  it("submits the phone normalized to E.164", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/telefono/i), "333 123 4567");
    await user.click(screen.getByRole("button", { name: /continua/i }));

    expect(onSubmit).toHaveBeenCalledWith("+393331234567", undefined);
  });

  it("submits the optional instagram handle stripped of the @", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/telefono/i), "3331234567");
    await user.type(screen.getByLabelText(/instagram/i), "@Lorenzo.Algerii");
    await user.click(screen.getByRole("button", { name: /continua/i }));

    expect(onSubmit).toHaveBeenCalledWith("+393331234567", "lorenzo.algerii");
  });

  it("rejects an instagram handle with spaces without blocking the phone", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText(/telefono/i), "3331234567");
    await user.type(screen.getByLabelText(/instagram/i), "non valido");
    await user.click(screen.getByRole("button", { name: /continua/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/instagram/i);
  });

  it("calls onCancel from the cancel button", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: /annulla/i }));

    expect(onCancel).toHaveBeenCalled();
  });
});

describe("PhoneRequiredDialog — firma", () => {
  it("B10: shakes the phone field once on an invalid number and keeps what was typed", async () => {
    const user = userEvent.setup();
    render(<PhoneRequiredDialog open onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const input = screen.getByLabelText(/telefono/i);
    await user.type(input, "123");
    await user.click(screen.getByRole("button", { name: /continua/i }));
    expect(input).toHaveClass("firma-shake");
    expect(input).toHaveValue("123");
  });

  it("shows the server error of the last attempt", () => {
    render(
      <PhoneRequiredDialog
        open
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
        serverError="Errore interno."
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Errore interno.");
  });

  it("B2: the button says it is working while the call is pending", () => {
    render(<PhoneRequiredDialog open onSubmit={vi.fn()} onCancel={vi.fn()} isSubmitting />);
    const button = screen.getByRole("button", { name: /invio/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });
});
