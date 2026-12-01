import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubscriberTable } from "./SubscriberTable";
import { ToastProvider } from "@/components/firma/toast";

// The machine running CI here is slow: cold renders can pass 5 s.
vi.setConfig({ testTimeout: 20000 });

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockSubscribers = [
  {
    id: "1",
    email: "confirmed@test.com",
    name: "Luca",
    status: "confirmed",
    created_at: "2026-01-15T10:00:00Z",
    confirmed_at: "2026-01-15T11:00:00Z",
  },
  {
    id: "2",
    email: "pending@test.com",
    name: null,
    status: "pending",
    created_at: "2026-01-16T10:00:00Z",
    confirmed_at: null,
  },
  {
    id: "3",
    email: "blocked@test.com",
    name: "Marco",
    status: "blocked",
    created_at: "2026-01-17T10:00:00Z",
    confirmed_at: null,
  },
  {
    id: "4",
    email: "expired@test.com",
    name: null,
    status: "expired",
    created_at: "2026-01-01T10:00:00Z",
    confirmed_at: null,
  },
];

// Default mock implementation: parses ?status=<state> from URL and returns
// only the subscribers in that state, mirroring the backend filter. Includes
// total/filteredTotal/statusCounts/followUpAvailable so the component reads
// fully populated responses (matches the real /api/admin/subscribers shape).
function statusCountsFor(rows: typeof mockSubscribers) {
  return {
    confirmed: rows.filter((s) => s.status === "confirmed").length,
    pending: rows.filter((s) => s.status === "pending").length,
    blocked: rows.filter((s) => s.status === "blocked").length,
    expired: rows.filter((s) => s.status === "expired").length,
  };
}

function listResponse(rows: typeof mockSubscribers, status: string | null) {
  const filtered = status ? rows.filter((s) => s.status === status) : rows;
  return {
    ok: true,
    json: async () => ({
      subscribers: filtered,
      total: rows.length,
      filteredTotal: filtered.length,
      statusCounts: statusCountsFor(rows),
      followUpAvailable: true,
      followUpReadyCount: 0,
    }),
  } as Response;
}

function defaultFetchImpl(input: string | URL | Request) {
  const url = typeof input === "string" ? input : input.toString();
  const match = url.match(/[?&]status=([^&]+)/);
  const status = match ? match[1] : null;
  return Promise.resolve(listResponse(mockSubscribers, status));
}

describe("SubscriberTable", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    // Default: every test gets a fetch mock that filters by ?status=
    // unless overridden with mockReturnValueOnce / mockResolvedValueOnce
    // / mockRejectedValueOnce for that specific scenario.
    mockFetch.mockImplementation(defaultFetchImpl);
  });

  it("shows loading state initially", () => {
    mockFetch.mockReset(); // override default: never-resolves promise
    mockFetch.mockReturnValueOnce(new Promise(() => {}));
    render(<SubscriberTable />);
    // B7: blurred skeleton rows instead of the "Caricamento..." text.
    expect(screen.getByRole("status", { name: /Caricamento/ })).toBeInTheDocument();
  });

  it("renders confirmed subscribers by default", async () => {
    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getAllByText("confirmed@test.com").length).toBeGreaterThanOrEqual(1);
    });
    // Pending and blocked should not be visible in confirmed tab
    expect(screen.queryByText("pending@test.com")).not.toBeInTheDocument();
    expect(screen.queryByText("blocked@test.com")).not.toBeInTheDocument();
  });

  it("shows all 4 stat cards with correct counts", async () => {
    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByText("Totali")).toBeInTheDocument();
      // "Confermati", "In attesa", "Bloccati" appear in both stat cards and tabs
      expect(screen.getAllByText("Confermati").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("In attesa").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("Bloccati").length).toBeGreaterThanOrEqual(2);
    });
  });

  it("shows 3 tabs", async () => {
    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /^Confermati/ })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /^In attesa/ })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /^Bloccati/ })).toBeInTheDocument();
    });
  });

  it("switches tab to show pending subscribers", async () => {
    const user = userEvent.setup();
    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /^In attesa/ })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: /^In attesa/ }));

    await waitFor(() => {
      expect(screen.getAllByText("pending@test.com").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText("confirmed@test.com")).not.toBeInTheDocument();
  });

  it("switches tab to show blocked subscribers", async () => {
    const user = userEvent.setup();
    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /^Bloccati/ })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: /^Bloccati/ }));

    await waitFor(() => {
      expect(screen.getAllByText("blocked@test.com").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText("confirmed@test.com")).not.toBeInTheDocument();
  });

  it("shows error state on fetch failure", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByText("Errore nel caricamento degli iscritti.")).toBeInTheDocument();
      expect(screen.getByText("Riprova")).toBeInTheDocument();
    });
  });

  it("shows empty message when no subscribers in tab", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ subscribers: [] }),
    });

    render(<SubscriberTable />);

    await waitFor(() => {
      expect(screen.getByText("Nessun iscritto in questa sezione.")).toBeInTheDocument();
    });
  });

  it("shows followUpReadyCount from API on confirmed tab — regression bug #1", async () => {
    // API returns followUpReadyCount: 5 regardless of active tab
    mockFetch.mockImplementation((input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      const match = url.match(/[?&]status=([^&]+)/);
      const status = match ? match[1] : null;
      const filtered = status
        ? mockSubscribers.filter((s) => s.status === status)
        : mockSubscribers;
      return Promise.resolve({
        ok: true,
        json: async () => ({
          subscribers: filtered,
          total: mockSubscribers.length,
          filteredTotal: filtered.length,
          statusCounts: statusCountsFor(mockSubscribers),
          followUpAvailable: true,
          followUpReadyCount: 5,
        }),
      } as Response);
    });

    render(<SubscriberTable />);
    // Default tab is "confirmed" — confirmed subscribers have no pending rows
    // Old bug: eligiblePending computed from confirmed tab's data → always 0
    // Fix: followUpReadyCount comes from API and stays 5
    await waitFor(() => screen.getByTestId("followup-ready-count"));
    expect(screen.getByTestId("followup-ready-count").textContent).toBe("5");
  });
});

describe("SubscriberTable — sunset tab", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(defaultFetchImpl);
  });

  it("offers a tab for the expired subscribers", async () => {
    render(<SubscriberTable />);
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Scaduti/i })).toBeInTheDocument();
    });
  });

  it("lists the expired subscribers when that tab is selected", async () => {
    const user = userEvent.setup();
    render(<SubscriberTable />);
    await waitFor(() => expect(screen.getByRole("tab", { name: /Scaduti/i })).toBeInTheDocument());

    await user.click(screen.getByRole("tab", { name: /Scaduti/i }));

    // The component renders both the mobile card list and the desktop table.
    await waitFor(() => {
      expect(screen.getAllByText("expired@test.com").length).toBeGreaterThan(0);
    });
    expect(mockFetch.mock.calls.some(([url]) => String(url).includes("status=expired"))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Firma di prodotto (B1, B3, B4, B5, B6, B7, B8, B16, F4)
// ---------------------------------------------------------------------------

const twoPending = [
  ...mockSubscribers,
  {
    id: "5",
    email: "altro@test.com",
    name: "Giulia",
    status: "pending",
    created_at: "2026-01-18T10:00:00Z",
    confirmed_at: null,
  },
];

type Call = { url: string; method: string; body: unknown };

function routedFetch(initialRows: typeof mockSubscribers, calls: Call[]) {
  // Stateful like the real API: block/unblock/delete change what the next
  // list request returns.
  let rows = initialRows.map((r) => ({ ...r }));
  return (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.includes("/api/admin/follow-up")) {
      return Promise.resolve({
        ok: true,
        json: async () => ({ sent: 1, skipped: 0, errors: 0 }),
      } as Response);
    }
    if (method === "PATCH" || method === "DELETE") {
      const id = url.split("/").pop();
      if (method === "DELETE") {
        rows = rows.filter((r) => r.id !== id);
      } else {
        const action = (JSON.parse(String(init?.body)) as { action: string }).action;
        rows = rows.map((r) =>
          r.id === id ? { ...r, status: action === "block" ? "blocked" : "unsubscribed" } : r,
        );
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) } as Response);
    }
    const match = url.match(/[?&]status=([^&]+)/);
    return Promise.resolve(listResponse(rows, match ? match[1] : null));
  };
}

function renderWithToasts() {
  return render(
    <ToastProvider>
      <SubscriberTable />
    </ToastProvider>,
  );
}

function toastRegion() {
  return screen.getByRole("region", { name: "Notifiche" });
}

describe("SubscriberTable — firma", { timeout: 20000 }, () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    mockFetch.mockReset();
    mockFetch.mockImplementation(routedFetch(twoPending, calls));
  });

  it("B3/F4: tabs carry their counters and stay mounted while the next tab loads", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    const pendingTab = await screen.findByRole("tab", { name: /^In attesa/ });
    expect(within(pendingTab).getByText("2", { selector: ".sr-only" })).toBeInTheDocument();

    let resolveList: (r: Response) => void = () => {};
    mockFetch.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (resolveList = resolve)),
    );
    await user.click(pendingTab);
    // Rows region shows the skeleton, the tablist is still there.
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: /Caricamento/ })).toBeInTheDocument();
    resolveList(listResponse(twoPending, "pending"));
    await waitFor(() => expect(screen.getAllByText("altro@test.com").length).toBeGreaterThan(0));
  });

  it("B6: each row uses the shared status badge", async () => {
    renderWithToasts();
    await waitFor(() =>
      expect(screen.getAllByText("confirmed@test.com").length).toBeGreaterThan(0),
    );
    const badges = document.querySelectorAll('.firma-badge[data-status="confirmed"]');
    expect(badges.length).toBeGreaterThan(0);
  });

  it("B1/B5: blocking removes the row and confirms with a toast without Annulla", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await waitFor(() =>
      expect(screen.getAllByText("confirmed@test.com").length).toBeGreaterThan(0),
    );

    await user.click(screen.getAllByRole("button", { name: "Blocca confirmed@test.com" })[0]);

    await waitFor(() =>
      expect(within(toastRegion()).getByText("Iscritto bloccato.")).toBeInTheDocument(),
    );
    // Unblock on the API moves the address to "unsubscribed", so a block
    // cannot really be undone: no Annulla.
    expect(
      within(toastRegion()).queryByRole("button", { name: "Annulla" }),
    ).not.toBeInTheDocument();
    expect(
      calls.some((c) => c.method === "PATCH" && (c.body as { action: string }).action === "block"),
    ).toBe(true);
    await waitFor(() => expect(screen.queryByText("confirmed@test.com")).not.toBeInTheDocument());
  });

  it("B1: unblocking offers Annulla, which blocks again with the same API", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await user.click(await screen.findByRole("tab", { name: /^Bloccati/ }));
    await waitFor(() => expect(screen.getAllByText("blocked@test.com").length).toBeGreaterThan(0));

    await user.click(screen.getAllByRole("button", { name: "Sblocca blocked@test.com" })[0]);
    const undo = await within(toastRegion()).findByRole("button", { name: "Annulla" });
    await user.click(undo);

    await waitFor(() => {
      const patches = calls.filter((c) => c.method === "PATCH");
      expect(patches.map((p) => (p.body as { action: string }).action)).toEqual([
        "unblock",
        "block",
      ]);
    });
  });

  it("B1: deleting confirms with a toast and offers no Annulla", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await waitFor(() =>
      expect(screen.getAllByText("confirmed@test.com").length).toBeGreaterThan(0),
    );

    await user.click(screen.getAllByRole("button", { name: "Elimina confirmed@test.com" })[0]);
    await user.click(screen.getByRole("button", { name: "Elimina" }));

    await waitFor(() =>
      expect(within(toastRegion()).getByText("Iscritto eliminato.")).toBeInTheDocument(),
    );
    expect(
      within(toastRegion()).queryByRole("button", { name: "Annulla" }),
    ).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it("B4/B1: the selection bar sends follow-ups to the selected, result in a toast", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await user.click(await screen.findByRole("tab", { name: /^In attesa/ }));
    const bar = await screen.findByRole("toolbar", { name: /selezione/i });
    expect(within(bar).getByText("selezionati")).toBeInTheDocument();

    await user.click(within(bar).getByRole("button", { name: "Invia ai selezionati (2)" }));

    await waitFor(() =>
      expect(within(toastRegion()).getByText(/Follow-up inviati: 1/)).toBeInTheDocument(),
    );
    expect(
      within(toastRegion()).queryByRole("button", { name: "Annulla" }),
    ).not.toBeInTheDocument();
    const post = calls.find((c) => c.url.includes("/api/admin/follow-up"));
    expect(post?.body).toEqual({ mode: "selected", subscriberIds: ["2", "5"] });
  });

  it("B4: hovering «Seleziona tutti» previews the rows it would add", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await user.click(await screen.findByRole("tab", { name: /^In attesa/ }));
    const bar = await screen.findByRole("toolbar", { name: /selezione/i });
    await user.click(within(bar).getByRole("button", { name: "Deseleziona" }));

    fireEvent.mouseEnter(screen.getByRole("button", { name: "Seleziona tutti" }));
    expect(document.querySelectorAll('[data-select-preview="true"]').length).toBeGreaterThan(0);
    fireEvent.mouseLeave(screen.getByRole("button", { name: "Seleziona tutti" }));
    expect(document.querySelectorAll('[data-select-preview="true"]')).toHaveLength(0);
  });

  it("B16: the search pill filters the loaded rows and the selection follows it", async () => {
    const user = userEvent.setup();
    renderWithToasts();
    await user.click(await screen.findByRole("tab", { name: /^In attesa/ }));
    await waitFor(() => expect(screen.getAllByText("altro@test.com").length).toBeGreaterThan(0));

    fireEvent.change(screen.getByRole("searchbox", { name: "Cerca iscritti" }), {
      target: { value: "giulia" },
    });

    expect(screen.getByText("1 risultato")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("pending@test.com")).not.toBeInTheDocument());
    const bar = screen.getByRole("toolbar", { name: /selezione/i });
    await user.click(within(bar).getByRole("button", { name: "Invia ai selezionati (1)" }));
    await waitFor(() => {
      const post = calls.find((c) => c.url.includes("/api/admin/follow-up"));
      expect(post?.body).toEqual({ mode: "selected", subscriberIds: ["5"] });
    });
  });

  it("B8: an empty tab shows the empty state with one action", async () => {
    const user = userEvent.setup();
    mockFetch.mockImplementation(
      routedFetch(
        mockSubscribers.filter((s) => s.status !== "blocked"),
        calls,
      ),
    );
    renderWithToasts();
    await user.click(await screen.findByRole("tab", { name: /^Bloccati/ }));
    expect(await screen.findByText("Nessun iscritto in questa sezione.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Torna ai confermati" }));
    expect(screen.getByRole("tab", { name: /^Confermati/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
