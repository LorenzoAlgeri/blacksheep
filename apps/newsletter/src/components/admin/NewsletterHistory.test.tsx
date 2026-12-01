import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within, cleanup, fireEvent } from "@testing-library/react";
import { NewsletterHistory } from "./NewsletterHistory";
import { ToastProvider } from "@/components/firma/toast";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

afterEach(cleanup);

beforeEach(() => {
  mockFetch.mockReset();
});

const row = (overrides: Record<string, unknown>) => ({
  id: "c1",
  subject: "Lunedì",
  source: "manual",
  recipientCount: 10,
  sentCount: 10,
  pendingCount: 0,
  uniqueOpens: 4,
  openRate: 40,
  sentAt: "2026-11-24T18:00:00Z",
  createdAt: "2026-11-24T17:59:00Z",
  canResume: false,
  hasStoredHtml: true,
  ...overrides,
});

function history(rows: unknown[]) {
  return { ok: true, json: async () => ({ history: rows }) } as Response;
}

function renderHistory() {
  return render(
    <ToastProvider>
      <NewsletterHistory />
    </ToastProvider>,
  );
}

describe("NewsletterHistory — firma", { timeout: 20000 }, () => {
  it("B7: skeleton rows while the history loads", () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    renderHistory();
    expect(screen.getByRole("status", { name: /Caricamento/ })).toBeInTheDocument();
  });

  it("B8: empty history shows the empty state with an action that reloads", async () => {
    mockFetch.mockResolvedValue(history([]));
    renderHistory();
    expect(await screen.findByText("Nessun invio ancora tracciato.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aggiorna" }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
  });

  it("B6: sent, partial and queued campaigns use the shared badge", async () => {
    mockFetch.mockResolvedValue(
      history([
        row({ id: "a" }),
        row({ id: "b", canResume: true, pendingCount: 3 }),
        row({ id: "c", sentAt: null }),
      ]),
    );
    renderHistory();
    await waitFor(() =>
      expect(document.querySelector('.firma-badge[data-status="sent"]')).not.toBeNull(),
    );
    expect(screen.getByText("Parziale · 3 mancanti")).toBeInTheDocument();
    expect(document.querySelector('.firma-badge[data-status="scheduled"]')).not.toBeNull();
  });

  it("B1: the resume outcome is a toast, with no Annulla (e-mails)", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mockFetch.mockImplementation((input: string) =>
      String(input).includes("/resume")
        ? Promise.resolve({
            ok: true,
            json: async () => ({
              delivered: 3,
              retryable: 0,
              failed: 0,
              status: "complete",
              sent: 10,
              total: 10,
            }),
          } as Response)
        : Promise.resolve(history([row({ canResume: true, pendingCount: 3 })])),
    );
    renderHistory();
    fireEvent.click(await screen.findByRole("button", { name: "Riprendi" }));
    const region = screen.getByRole("region", { name: "Notifiche" });
    await waitFor(() =>
      expect(within(region).getByText(/Resume completata: 3 consegnate/)).toBeInTheDocument(),
    );
    expect(within(region).queryByRole("button", { name: "Annulla" })).not.toBeInTheDocument();
  });
});
