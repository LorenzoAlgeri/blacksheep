import { describe, it, expect, vi, beforeEach } from "vitest";
import { signCheckinToken } from "@/lib/qr-token";

vi.mock("next/server", () => ({
  NextRequest: class MockNextRequest extends Request {
    constructor(input: string | URL, init?: RequestInit) {
      super(input, init);
    }
  },
}));

const { state } = vi.hoisted(() => ({
  state: {
    session: null as unknown,
    registrationsResponse: { data: null as unknown, error: null as unknown },
    attendanceResponse: { data: null as unknown, error: null as unknown },
    insertResponse: { error: null as unknown },
    insertedRows: [] as Record<string, unknown>[][],
  },
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(() => Promise.resolve(state.session)) }));

vi.mock("@/lib/supabase", () => {
  const registrationsBuilder = {
    select: vi.fn(() => registrationsBuilder),
    eq: vi.fn(() => registrationsBuilder),
    in: vi.fn(() => Promise.resolve(state.registrationsResponse)),
  };
  const attendanceSelectBuilder = {
    select: vi.fn(() => attendanceSelectBuilder),
    eq: vi.fn(() => attendanceSelectBuilder),
    in: vi.fn(() => Promise.resolve(state.attendanceResponse)),
  };
  const attendanceBuilder = {
    select: vi.fn(() => attendanceSelectBuilder),
    eq: vi.fn(() => attendanceSelectBuilder),
    insert: vi.fn((rows: unknown) => {
      state.insertedRows.push(rows as Record<string, unknown>[]);
      return Promise.resolve(state.insertResponse);
    }),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "list_event_registrations") return registrationsBuilder;
        if (table === "event_attendance") return attendanceBuilder;
        throw new Error(`Unexpected table: ${table}`);
      }),
    }),
  };
});

let POST: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const SECRET = "test-qr-secret-that-is-long-enough-002";
const OTHER_SECRET = "test-qr-secret-that-is-long-enough-003";
const EVENT_ID = "55555555-5555-4555-8555-555555555555";
const REG_1 = "11111111-1111-4111-8111-111111111111";
const REG_2 = "22222222-2222-4222-8222-222222222222";
const REG_OTHER_EVENT = "99999999-9999-4999-8999-999999999999";

const ctx = () => ({ params: Promise.resolve({ id: EVENT_ID }) });

function makeRequest(scans: { token: string; scannedAt?: string }[]): Request {
  return new Request(`http://localhost:3000/api/admin/events/${EVENT_ID}/checkin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scans }),
  });
}

beforeEach(async () => {
  vi.resetModules();
  process.env.QR_SIGNING_SECRET = SECRET;
  state.session = { user: { email: "admin@test.com" } };
  state.registrationsResponse = {
    data: [
      { id: REG_1, subscriber_id: "sub-1" },
      { id: REG_2, subscriber_id: "sub-2" },
    ],
    error: null,
  };
  state.attendanceResponse = { data: [], error: null };
  state.insertResponse = { error: null };
  state.insertedRows = [];
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

describe("POST /api/admin/events/[id]/checkin", () => {
  it("refuses an unauthenticated request", async () => {
    state.session = null;
    const res = await POST(makeRequest([{ token: signCheckinToken(REG_1, SECRET) }]), ctx());
    expect(res.status).toBe(401);
    expect(state.insertedRows).toHaveLength(0);
  });

  it("records a valid scan and reports it as ok", async () => {
    const res = await POST(
      makeRequest([
        { token: signCheckinToken(REG_1, SECRET), scannedAt: "2026-09-15T00:10:00.000Z" },
      ]),
      ctx(),
    );
    const json = await res.json();

    expect(json.results[0].status).toBe("ok");
    expect(state.insertedRows[0][0]).toMatchObject({
      event_id: EVENT_ID,
      subscriber_id: "sub-1",
      attended_at: "2026-09-15T00:10:00.000Z",
      marked_by: "admin@test.com",
    });
  });

  it("keeps the door time, not the sync time, when the queue drains later", async () => {
    await POST(
      makeRequest([
        { token: signCheckinToken(REG_1, SECRET), scannedAt: "2026-09-15T01:45:00.000Z" },
      ]),
      ctx(),
    );
    expect(state.insertedRows[0][0]).toMatchObject({ attended_at: "2026-09-15T01:45:00.000Z" });
  });

  it("rejects a forged token and writes nothing", async () => {
    const forged = signCheckinToken(REG_1, OTHER_SECRET);
    const res = await POST(makeRequest([{ token: forged }]), ctx());
    const json = await res.json();

    expect(json.results[0].status).toBe("invalid");
    expect(state.insertedRows).toHaveLength(0);
  });

  it("reports a pass from another event as unknown", async () => {
    const res = await POST(
      makeRequest([{ token: signCheckinToken(REG_OTHER_EVENT, SECRET) }]),
      ctx(),
    );
    const json = await res.json();
    expect(json.results[0].status).toBe("unknown");
  });

  it("reports a guest already inside without touching their original entry time", async () => {
    state.attendanceResponse = {
      data: [{ subscriber_id: "sub-1", attended_at: "2026-09-15T00:05:00.000Z" }],
      error: null,
    };
    const res = await POST(makeRequest([{ token: signCheckinToken(REG_1, SECRET) }]), ctx());
    const json = await res.json();

    expect(json.results[0].status).toBe("already");
    expect(json.results[0].attendedAt).toBe("2026-09-15T00:05:00.000Z");
    expect(state.insertedRows).toHaveLength(0);
  });

  it("collapses a double scan inside the same batch into one entry", async () => {
    const token = signCheckinToken(REG_1, SECRET);
    const res = await POST(makeRequest([{ token }, { token }]), ctx());
    const json = await res.json();

    expect(json.results.map((r: { status: string }) => r.status)).toEqual(["ok", "already"]);
    expect(state.insertedRows[0]).toHaveLength(1);
  });

  it("processes a mixed batch, one verdict per scan in order", async () => {
    const res = await POST(
      makeRequest([
        { token: signCheckinToken(REG_1, SECRET) },
        { token: "non-e-un-pass" },
        { token: signCheckinToken(REG_2, SECRET) },
      ]),
      ctx(),
    );
    const json = await res.json();
    expect(json.results.map((r: { status: string }) => r.status)).toEqual(["ok", "invalid", "ok"]);
    expect(json.saved).toBe(2);
  });

  it("rejects a body that is not a scan batch", async () => {
    const bad = new Request(`http://localhost:3000/api/admin/events/${EVENT_ID}/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nope: true }),
    });
    const res = await POST(bad, ctx());
    expect(res.status).toBe(400);
  });

  it("refuses an oversized batch instead of timing out mid-night", async () => {
    const token = signCheckinToken(REG_1, SECRET);
    const res = await POST(makeRequest(Array.from({ length: 501 }, () => ({ token }))), ctx());
    expect(res.status).toBe(400);
  });

  it("fails loudly when the signing secret is missing", async () => {
    delete process.env.QR_SIGNING_SECRET;
    const res = await POST(makeRequest([{ token: signCheckinToken(REG_1, SECRET) }]), ctx());
    expect(res.status).toBe(500);
  });
});
