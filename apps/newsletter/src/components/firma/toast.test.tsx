import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { ToastProvider, useToast } from "./toast";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Trigger({ onUndo }: { onUndo?: () => void }) {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.show({ message: "Salvato.", tone: "success" })}>ok</button>
      <button onClick={() => toast.show({ message: "Errore upload.", tone: "error" })}>ko</button>
      <button
        onClick={() =>
          toast.show({
            message: "Iscritto bloccato.",
            action: { label: "Annulla", onAction: onUndo! },
          })
        }
      >
        undo
      </button>
    </>
  );
}

describe("ToastProvider", () => {
  it("renders messages inside a polite live region", () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("ok"));
    const region = screen.getByRole("region", { name: /notifiche/i });
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Salvato.")).toBeInTheDocument();
  });

  it("marks error toasts with the error tone", () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("ko"));
    expect(screen.getByText("Errore upload.").closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      "error",
    );
  });

  it("removes a toast after its duration", () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("ok"));
    expect(screen.getByText("Salvato.")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.queryByText("Salvato.")).not.toBeInTheDocument();
  });

  it("runs the undo action and closes the toast", () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Trigger onUndo={onUndo} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("undo"));
    fireEvent.click(screen.getByRole("button", { name: "Annulla" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Iscritto bloccato.")).not.toBeInTheDocument();
  });

  it("can be closed by hand", () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("ok"));
    fireEvent.click(screen.getByRole("button", { name: /chiudi notifica/i }));
    expect(screen.queryByText("Salvato.")).not.toBeInTheDocument();
  });

  it("useToast outside a provider is a no-op, not a crash", () => {
    function Lonely() {
      const toast = useToast();
      return <button onClick={() => toast.show({ message: "x" })}>lonely</button>;
    }
    render(<Lonely />);
    expect(() => fireEvent.click(screen.getByText("lonely"))).not.toThrow();
  });
});
