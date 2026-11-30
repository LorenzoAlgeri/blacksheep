import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import SettingsPage from "./page";
import { ToastProvider } from "@/components/firma/toast";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function json(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 400, json: async () => body } as Response);
}

beforeEach(() => mockFetch.mockReset());
afterEach(cleanup);

function renderPage() {
  return render(
    <ToastProvider>
      <SettingsPage />
    </ToastProvider>,
  );
}

describe("SettingsPage — firma (B1, B2, B7)", () => {
  it("saves with a three-state button and confirms with a toast", async () => {
    mockFetch.mockImplementation((_url: string, init?: RequestInit) =>
      init?.method === "PUT" ? json({ ok: true }) : json({ tagline: "EVERY MONDAY", venue: "11" }),
    );
    renderPage();
    const save = await screen.findByRole("button", { name: "Salva" });
    fireEvent.click(save);
    expect(await screen.findByText("Impostazioni salvate.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvato" })).toHaveAttribute("data-state", "done");
  });

  it("shows the server error as an error toast", async () => {
    mockFetch.mockImplementation((_url: string, init?: RequestInit) =>
      init?.method === "PUT" ? json({ error: "Tagline troppo lunga" }, false) : json({}),
    );
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Salva" }));
    await waitFor(() =>
      expect(screen.getByText("Tagline troppo lunga").closest("[data-tone]")).toHaveAttribute(
        "data-tone",
        "error",
      ),
    );
  });

  it("shows skeleton rows while loading", () => {
    mockFetch.mockImplementation(() => new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: /caricamento/i })).toBeInTheDocument();
  });
});
