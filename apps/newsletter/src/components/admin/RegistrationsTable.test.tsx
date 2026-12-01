import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import { RegistrationsTable } from "./RegistrationsTable";
import type { RegistrationRow } from "./RegistrationsTable";
import { ToastProvider } from "@/components/firma/toast";
import { jobStore } from "@/components/firma/job-store";

// The machine running CI here is slow: cold renders can pass 5 s.
vi.setConfig({ testTimeout: 20000 });

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockSearch = new URLSearchParams();

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => "/admin/events/abc/registrations",
  useSearchParams: () => mockSearch,
}));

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

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

afterEach(cleanup);

beforeEach(() => {
  mockPush.mockReset();
  mockRefresh.mockReset();
  mockFetch.mockReset();
  mockSearch = new URLSearchParams();
});

const makeReg = (
  overrides: Partial<RegistrationRow["subscriber"]> = {},
  id = "r1",
  attended = false,
): RegistrationRow => ({
  id,
  registered_at: "2026-05-01T20:00:00Z",
  source: "form",
  attended,
  attended_at: attended ? "2026-05-01T22:00:00Z" : null,
  subscriber: {
    id: "s1",
    email: "test@example.com",
    name: "Test User",
    status: "confirmed",
    gender: "female",
    ...overrides,
  },
});

const baseProps = {
  total: 1,
  page: 1,
  pageSize: 50,
  eventId: "abc",
  csvHref: "/newsletter/api/admin/events/abc/registrations/export.csv",
  xlsxHref: "/newsletter/api/admin/events/abc/registrations/export.xlsx",
};

describe("RegistrationsTable", () => {
  it("renders stats cards", () => {
    render(
      <RegistrationsTable
        {...baseProps}
        registrations={[makeReg({ status: "confirmed", gender: "female" })]}
      />,
    );
    expect(screen.getByText("Totale")).toBeDefined();
    expect(screen.getByText("Donne (omaggio)")).toBeDefined();
    expect(screen.getByText("Confermati")).toBeDefined();
  });

  it("shows 'Nessuna registrazione' empty state when total is 0", () => {
    render(<RegistrationsTable {...baseProps} registrations={[]} total={0} />);
    expect(screen.getByText(/Nessuna registrazione/i)).toBeDefined();
  });

  it("shows the status filter options", () => {
    // B13: the three buttons became one filter menu; "TUTTI" is the chip's X.
    render(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    fireEvent.click(screen.getByRole("button", { name: /Filtra per stato/i }));
    expect(screen.getByRole("menuitemradio", { name: "Confermati" })).toBeDefined();
    expect(screen.getByRole("menuitemradio", { name: "In attesa" })).toBeDefined();
  });

  it("renders CSV export link with download attribute", () => {
    render(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    const csvLink = screen.getByText(/ESPORTA CSV/i).closest("a");
    expect(csvLink).toBeDefined();
    expect(csvLink?.getAttribute("download")).toBeDefined();
    expect(csvLink?.getAttribute("href")).toContain("export.csv");
  });

  it("renders gender as 'Donna' for female", () => {
    render(<RegistrationsTable {...baseProps} registrations={[makeReg({ gender: "female" })]} />);
    expect(screen.getAllByText("Donna").length).toBeGreaterThan(0);
  });

  it("renders '—' for null gender (legacy user)", () => {
    render(<RegistrationsTable {...baseProps} registrations={[makeReg({ gender: null })]} />);
    // Should not crash and email should be visible
    expect(screen.getAllByText("test@example.com").length).toBeGreaterThan(0);
  });

  it("shows a per-subscriber total event-registration count badge", () => {
    const reg: RegistrationRow = { ...makeReg({}, "r1"), eventCount: 3 };
    render(<RegistrationsTable {...baseProps} registrations={[reg]} />);
    // Badge is present (mobile + desktop) with an explanatory title and the number.
    expect(screen.getAllByTitle(/Iscrizioni a eventi/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
  });

  it("does not render the count badge when eventCount is missing", () => {
    render(<RegistrationsTable {...baseProps} registrations={[makeReg({}, "r1")]} />);
    expect(screen.queryAllByTitle(/Iscrizioni a eventi/i)).toHaveLength(0);
  });

  it("uses server-provided full-event stats, not the paginated page (bug: counter capped at page size)", () => {
    // The visible page holds only 2 rows, but the event has 137 registrations.
    // The stat cards must reflect the whole event (137 / 42 present), not the page (2).
    render(
      <RegistrationsTable
        {...baseProps}
        registrations={[
          makeReg({ status: "confirmed" }, "r1"),
          makeReg({ status: "confirmed" }, "r2"),
        ]}
        total={137}
        stats={{ total: 137, confirmed: 120, pending: 17, women: 60, men: 70, womenConfirmed: 55 }}
        attendedCount={42}
      />,
    );
    // "Totale" card shows 137 (not 2)
    expect(screen.getByText("137")).toBeDefined();
    // "Presenti" card shows 42 (not the 0 attended in the 2-row page)
    expect(screen.getByText("42")).toBeDefined();
    // "Confermati" card shows 120 (not 2)
    expect(screen.getByText("120")).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// Firma di prodotto (B1, B6, B7/B8, B13, F9, F13)
// ---------------------------------------------------------------------------

function renderWithToasts(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

const anna = makeReg({ id: "s-anna", email: "anna@example.com", name: "Anna" }, "r-anna");
const bruno = makeReg(
  { id: "s-bruno", email: "bruno@example.com", name: "Bruno" },
  "r-bruno",
  true,
);

describe("RegistrationsTable — firma", { timeout: 20000 }, () => {
  it("B6: the subscriber status uses the shared badge", () => {
    render(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    expect(
      document.querySelectorAll('.firma-badge[data-status="confirmed"]').length,
    ).toBeGreaterThan(0);
  });

  it("B13: the active filter is a chip and its X removes the filter", () => {
    mockSearch = new URLSearchParams("status=confirmed&page=2");
    render(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    expect(screen.getByText("Stato: Confermati")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Togli filtro Stato: Confermati" }));
    expect(mockPush).toHaveBeenCalledWith("/admin/events/abc/registrations");
  });

  it("B13: choosing a filter puts it in the URL and resets the page", () => {
    mockSearch = new URLSearchParams("page=3");
    render(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    fireEvent.click(screen.getByRole("button", { name: /Filtra per stato/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "In attesa" }));
    expect(mockPush).toHaveBeenCalledWith("/admin/events/abc/registrations?status=pending");
  });

  it("F13: whoever is inside sinks to the bottom of the list", () => {
    render(<RegistrationsTable {...baseProps} total={2} registrations={[bruno, anna]} />);
    const table = screen.getByRole("table", { name: "Lista registrazioni" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("anna@example.com");
    expect(rows[1]).toHaveTextContent("bruno@example.com");
  });

  it("F13: «Segna entrato» becomes «Entrato · Annulla» and Annulla undoes it", async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    renderWithToasts(
      <RegistrationsTable {...baseProps} registrations={[anna]} attendedCount={0} />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Segna entrato anna@example.com" })[0]);

    const undo = await screen.findAllByRole("button", {
      name: "Annulla ingresso di anna@example.com",
    });
    expect(screen.getAllByText("Entrato").length).toBeGreaterThan(0);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/events/abc/attendance"),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ subscriberId: "s-anna" }) }),
    );
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());

    fireEvent.click(undo[0]);
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: "Segna entrato anna@example.com" }).length,
      ).toBeGreaterThan(0),
    );
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("F13: a failed check-in goes back and says so in a toast", async () => {
    mockFetch.mockResolvedValue({ ok: false, json: async () => ({ error: "x" }) });
    renderWithToasts(<RegistrationsTable {...baseProps} registrations={[anna]} />);

    fireEvent.click(screen.getAllByRole("button", { name: "Segna entrato anna@example.com" })[0]);

    const region = screen.getByRole("region", { name: "Notifiche" });
    await waitFor(() =>
      expect(within(region).getByText("Presenza non salvata. Riprova.")).toBeDefined(),
    );
    expect(
      screen.getAllByRole("button", { name: "Segna entrato anna@example.com" }).length,
    ).toBeGreaterThan(0);
  });

  it("B1/F9: the Excel export runs as a job and ends with a toast", async () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    jobStore.reset();
    mockFetch.mockResolvedValue({
      ok: true,
      headers: new Headers({ "Content-Disposition": 'attachment; filename="lista.xlsx"' }),
      blob: async () => new Blob(["x"]),
    });
    const seen: string[] = [];
    const unsubscribe = jobStore.subscribe(() => {
      for (const job of jobStore.getSnapshot()) seen.push(job.status);
    });

    renderWithToasts(<RegistrationsTable {...baseProps} registrations={[makeReg()]} />);
    fireEvent.click(screen.getByText(/ESPORTA EXCEL/));

    const region = screen.getByRole("region", { name: "Notifiche" });
    await waitFor(() => expect(within(region).getByText("Export Excel scaricato.")).toBeDefined());
    expect(seen).toContain("running");
    expect(seen[seen.length - 1]).toBe("done");
    expect(mockFetch).toHaveBeenCalledWith(baseProps.xlsxHref);

    unsubscribe();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });
});
