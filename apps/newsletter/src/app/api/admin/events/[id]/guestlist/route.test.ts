import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyCheckinToken } from "@/lib/qr-token";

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
    eventResponse: { data: null as unknown, error: null as unknown },
    registrationsResponse: { data: null as unknown, error: null as unknown },
    attendanceResponse: { data: null as unknown, error: null as unknown },
  },
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(() => Promise.resolve(state.session)) }));

vi.mock("@/lib/supabase", () => {
  const eventBuilder = {
    select: vi.fn(() => eventBuilder),
    eq: vi.fn(() => eventBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.eventResponse)),
  };
  const registrationsBuilder = {
    select: vi.fn(() => registrationsBuilder),
    eq: vi.fn(() => registrationsBuilder),
    range: vi.fn((from: number, to: number) => {
      const rows = (state.registrationsResponse.data ?? []) as unknown[];
      const capped = Math.min(to - from + 1, 1000);
      return Promise.resolve({
        data: rows.slice(from, from + capped),
        error: state.registrationsResponse.error,
      });
    }),
    // Awaiting the builder without a range is the capped path.
    then: (resolve: (value: unknown) => unknown) => {
      const rows = (state.registrationsResponse.data ?? []) as unknown[];
      return Promise.resolve({
        data: rows.slice(0, 1000),
        error: state.registrationsResponse.error,
      }).then(resolve);
    },
  };
  const attendanceBuilder = {
    select: vi.fn(() => attendanceBuilder),
    eq: vi.fn(() => attendanceBuilder),
    range: vi.fn((from: number, to: number) => {
      const rows = (state.attendanceResponse.data ?? []) as unknown[];
      const capped = Math.min(to - from + 1, 1000);
      return Promise.resolve({
        data: rows.slice(from, from + capped),
        error: state.attendanceResponse.error,
      });
    }),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "list_events") return eventBuilder;
        if (table === "list_event_registrations") return registrationsBuilder;
        if (table === "event_attendance") return attendanceBuilder;
        throw new Error(`Unexpected table: ${table}`);
      }),
    }),
  };
});

let GET: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const SECRET = "test-qr-secret-that-is-long-enough-001";
const EVENT_ID = "55555555-5555-4555-8555-555555555555";
const REG_1 = "11111111-1111-4111-8111-111111111111";
const REG_2 = "22222222-2222-4222-8222-222222222222";

const ctx = () => ({ params: Promise.resolve({ id: EVENT_ID }) });
const req = () => new Request(`http://localhost:3000/api/admin/events/${EVENT_ID}/guestlist`);

beforeEach(async () => {
  vi.resetModules();
  process.env.QR_SIGNING_SECRET = SECRET;
  state.session = { user: { email: "admin@test.com" } };
  state.eventResponse = {
    data: {
      id: EVENT_ID,
      slug: "monday-night",
      title: "Monday Night",
      event_date: "2026-09-14T21:00:00.000Z",
    },
    error: null,
  };
  state.registrationsResponse = {
    data: [
      { id: REG_1, subscriber_id: "sub-1", subscriber: { name: "Mario", gender: "male" } },
      { id: REG_2, subscriber_id: "sub-2", subscriber: { name: null, gender: "female" } },
    ],
    error: null,
  };
  state.attendanceResponse = { data: [], error: null };
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
});

describe("GET /api/admin/events/[id]/guestlist", () => {
  it("refuses an unauthenticated request", async () => {
    state.session = null;
    const res = await GET(req(), ctx());
    expect(res.status).toBe(401);
  });

  it("returns one entry per registration", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.guests).toHaveLength(2);
  });

  it("signs a valid check-in token for each guest", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    const first = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_1);
    expect(verifyCheckinToken(first.token, SECRET)).toEqual({
      valid: true,
      registrationId: REG_1,
    });
  });

  it("marks who is already inside, so a reopened list does not let them in twice", async () => {
    state.attendanceResponse = {
      data: [{ subscriber_id: "sub-2", attended_at: "2026-09-15T00:30:00.000Z" }],
      error: null,
    };
    const res = await GET(req(), ctx());
    const json = await res.json();
    const second = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_2);
    expect(second.attendedAt).toBe("2026-09-15T00:30:00.000Z");
  });

  it("carries the event details the door screen shows", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    expect(json.event.title).toBe("Monday Night");
  });

  it("404s for an event that does not exist", async () => {
    state.eventResponse = { data: null, error: null };
    const res = await GET(req(), ctx());
    expect(res.status).toBe(404);
  });

  it("fails loudly when the signing secret is missing", async () => {
    delete process.env.QR_SIGNING_SECRET;
    const res = await GET(req(), ctx());
    expect(res.status).toBe(500);
  });

  it("never leaks the guests' email addresses to the door device", async () => {
    const res = await GET(req(), ctx());
    const text = await res.text();
    expect(text).not.toContain("@");
  });
});

describe("GET guestlist — the whole list, not the first page", () => {
  it("pages through the registrations instead of stopping at the Supabase cap", async () => {
    // 1200 people on the door list: an uncapped query would hand back 1000 and
    // the last 200 would read as "NON IN LISTA" at the door.
    state.registrationsResponse = {
      data: Array.from({ length: 1200 }, (_, i) => ({
        id: `1111${String(i).padStart(4, "0")}-1111-4111-8111-111111111111`.slice(0, 36),
        subscriber_id: `sub-${i}`,
        subscriber: { name: `Ospite ${i}`, gender: "female" },
      })),
      error: null,
    };

    const res = await GET(req(), ctx());
    const json = await res.json();

    expect(json.guests).toHaveLength(1200);
  });
});
