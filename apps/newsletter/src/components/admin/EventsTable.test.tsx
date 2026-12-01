import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, within, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventsTable } from "./EventsTable";
import { ToastProvider } from "@/components/firma/toast";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// The machine running CI here is slow: cold renders can pass 5 s.
vi.setConfig({ testTimeout: 20000 });

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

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

afterEach(cleanup);

const EVENT = {
  id: "e1",
  title: "Lunedì nero",
  slug: "lunedi-nero",
  event_date: "2026-12-07T22:00:00Z",
  venue: "Milano",
  description: null,
  capacity: 200,
  status: "published" as const,
  published_at: "2026-11-01T10:00:00Z",
  created_at: null,
  created_by: null,
};

type Call = { url: string; method: string; body: unknown };

function routed(events: (typeof EVENT)[], calls: Call[]) {
  let current = events.map((e) => ({ ...e }));
  return (input: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: String(input), method, body });
    if (method === "DELETE") {
      current = current.map((e) =>
        String(input).includes(e.id) ? { ...e, status: "archived" as never } : e,
      );
      return Promise.resolve({ ok: true, status: 204 } as Response);
    }
    if (method === "PATCH") {
      current = current.map((e) => (String(input).includes(e.id) ? { ...e, ...body } : e));
      return Promise.resolve({ ok: true, json: async () => ({ event: {} }) } as Response);
    }
    return Promise.resolve({
      ok: true,
      json: async () => ({ events: current, total: current.length, page: 1, pageSize: 20 }),
    } as Response);
  };
}

function renderTable() {
  return render(
    <ToastProvider>
      <EventsTable />
    </ToastProvider>,
  );
}

describe("EventsTable — firma", { timeout: 20000 }, () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    mockFetch.mockReset();
  });

  it("B7: shows skeleton rows while loading", () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    renderTable();
    expect(screen.getByRole("status", { name: /Caricamento/ })).toBeInTheDocument();
  });

  it("B8: no events shows the empty state with «Crea il primo evento»", async () => {
    mockFetch.mockImplementation(routed([], calls));
    renderTable();
    const link = await screen.findByRole("link", { name: "Crea il primo evento" });
    expect(link).toHaveAttribute("href", "/admin/events/new");
  });

  it("B6: the status uses the shared badge", async () => {
    mockFetch.mockImplementation(routed([EVENT], calls));
    renderTable();
    await waitFor(() => expect(screen.getAllByText("Lunedì nero").length).toBeGreaterThan(0));
    expect(
      document.querySelectorAll('.firma-badge[data-status="published"]').length,
    ).toBeGreaterThan(0);
  });

  it("B1: archiving confirms with a toast whose Annulla restores the previous status", async () => {
    const user = userEvent.setup();
    mockFetch.mockImplementation(routed([EVENT], calls));
    renderTable();
    await waitFor(() => expect(screen.getAllByText("Lunedì nero").length).toBeGreaterThan(0));

    await user.click(screen.getAllByRole("button", { name: "Archivia Lunedì nero" })[0]);
    await user.click(screen.getByRole("button", { name: "ARCHIVIA" }));

    const region = screen.getByRole("region", { name: "Notifiche" });
    await waitFor(() => expect(within(region).getByText("Evento archiviato.")).toBeInTheDocument());
    // The row stays (archived events are still listed) and its badge changes.
    await waitFor(() =>
      expect(
        document.querySelectorAll('.firma-badge[data-status="archived"]').length,
      ).toBeGreaterThan(0),
    );

    await user.click(within(region).getByRole("button", { name: "Annulla" }));
    await waitFor(() => {
      const patch = calls.find((c) => c.method === "PATCH");
      expect(patch?.body).toEqual({ status: "published" });
    });
  });

  it("B1: a failed archive says so in an error toast", async () => {
    const user = userEvent.setup();
    const ok = routed([EVENT], calls);
    mockFetch.mockImplementation((input: string, init?: RequestInit) =>
      init?.method === "DELETE"
        ? Promise.resolve({ ok: false, status: 500 } as Response)
        : ok(input, init),
    );
    renderTable();
    await waitFor(() => expect(screen.getAllByText("Lunedì nero").length).toBeGreaterThan(0));
    await user.click(screen.getAllByRole("button", { name: "Archivia Lunedì nero" })[0]);
    await user.click(screen.getByRole("button", { name: "ARCHIVIA" }));
    const region = screen.getByRole("region", { name: "Notifiche" });
    await waitFor(() =>
      expect(
        within(region).getByText("Errore durante l'archiviazione. Riprova."),
      ).toBeInTheDocument(),
    );
  });
});
