import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { signCheckinToken } from "@/lib/qr-token";

const { state } = vi.hoisted(() => ({
  state: {
    registrationResponse: { data: null as unknown, error: null as unknown },
    attendanceResponse: { data: null as unknown, error: null as unknown },
    attendanceFilters: [] as [string, unknown][],
    notFoundCalls: 0,
  },
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    state.notFoundCalls += 1;
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/lib/supabase", () => {
  const registrationBuilder = {
    select: vi.fn(() => registrationBuilder),
    eq: vi.fn(() => registrationBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.registrationResponse)),
  };
  const attendanceBuilder = {
    select: vi.fn(() => attendanceBuilder),
    eq: vi.fn((column: string, value: unknown) => {
      state.attendanceFilters.push([column, value]);
      return attendanceBuilder;
    }),
    maybeSingle: vi.fn(() => Promise.resolve(state.attendanceResponse)),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) =>
        table === "event_attendance" ? attendanceBuilder : registrationBuilder,
      ),
    }),
  };
});

const SECRET = "test-signing-secret-at-least-32-chars-long";
const REG_ID = "11111111-1111-4111-8111-111111111111";

let PassPage: (props: { params: Promise<{ token: string }> }) => Promise<React.JSX.Element>;

async function renderPass(token: string) {
  const jsx = await PassPage({ params: Promise.resolve({ token }) });
  render(jsx);
}

beforeEach(async () => {
  cleanup();
  vi.resetModules();
  process.env.BLACKSHEEP_LIST_ENABLED = "true";
  process.env.QR_SIGNING_SECRET = SECRET;
  state.notFoundCalls = 0;
  state.attendanceFilters = [];
  state.registrationResponse = {
    data: {
      id: REG_ID,
      subscriber_id: "sub-1",
      event: {
        id: "evt-1",
        title: "Monday Night",
        event_date: "2026-09-14T21:00:00.000Z",
        venue: "11 Clubroom",
      },
    },
    error: null,
  };
  state.attendanceResponse = { data: null, error: null };
  const mod = await import("./page");
  PassPage = mod.default as unknown as typeof PassPage;
});

describe("PassPage", () => {
  it("reassures the guest and shows the event", async () => {
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.getByRole("heading", { name: /IL TUO PASS/i })).toBeInTheDocument();
    expect(screen.getByText("Monday Night")).toBeInTheDocument();
    expect(screen.getByText(/11 Clubroom/)).toBeInTheDocument();
  });

  it("tells the guest that the staff does the scanning", async () => {
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.getByText(/staff/i)).toBeInTheDocument();
  });

  it("shows the entry time once the guest is already inside", async () => {
    state.attendanceResponse = { data: { attended_at: "2026-09-15T00:30:00.000Z" }, error: null };
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.getByText(/gi[àa] registrato/i)).toBeInTheDocument();
  });

  it("rejects a forged token", async () => {
    await renderPass(signCheckinToken(REG_ID, "another-signing-secret-at-least-32-chars"));
    expect(screen.getByRole("heading", { name: /NON VALIDO/i })).toBeInTheDocument();
  });

  it("rejects a token whose registration no longer exists", async () => {
    state.registrationResponse = { data: null, error: null };
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.getByRole("heading", { name: /NON VALIDO/i })).toBeInTheDocument();
  });

  it("never shows the guest's name: holding the link is not proof of identity", async () => {
    state.registrationResponse = {
      data: {
        id: REG_ID,
        subscriber_id: "sub-1",
        subscriber: { name: "Mario Rossi" },
        event: {
          title: "Monday Night",
          event_date: "2026-09-14T21:00:00.000Z",
          venue: "11 Clubroom",
        },
      },
      error: null,
    };
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.queryByText(/Mario Rossi/)).not.toBeInTheDocument();
  });

  it("is not reachable while the list feature is off", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    await expect(renderPass(signCheckinToken(REG_ID, SECRET))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.notFoundCalls).toBe(1);
  });
});

describe("PassPage — attendance is per event", () => {
  it("does not call a guest 'already inside' because of a different night", async () => {
    // The guest came to a previous event; this pass is for another one.
    state.attendanceResponse = { data: { attended_at: "2026-08-10T23:00:00.000Z" }, error: null };

    await renderPass(signCheckinToken(REG_ID, SECRET));

    const columns = state.attendanceFilters.map(([column]) => column);
    expect(columns).toContain("event_id");
    expect(columns).toContain("subscriber_id");
  });
});

describe("PassPage — F6 ticket", () => {
  it("shows the pass as a ticket with a QR the door scanner accepts", async () => {
    await renderPass(signCheckinToken(REG_ID, SECRET));
    const qr = screen.getByRole("img", { name: /qr del pass/i });
    expect(qr.querySelector("path")?.getAttribute("d")).toBeTruthy();
    expect(qr.closest("[data-pass-ticket]")).not.toBeNull();
  });

  it("shows no QR once the entry is used, nor for an invalid pass", async () => {
    state.attendanceResponse = { data: { attended_at: "2026-09-15T00:30:00.000Z" }, error: null };
    await renderPass(signCheckinToken(REG_ID, SECRET));
    expect(screen.queryByRole("img", { name: /qr del pass/i })).toBeNull();
    cleanup();

    await renderPass(signCheckinToken(REG_ID, "another-signing-secret-at-least-32-chars"));
    expect(screen.queryByRole("img", { name: /qr del pass/i })).toBeNull();
  });
});
