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
    /** Every registration row of these subscribers, across all events. */
    registrationsHistory: [] as { subscriber_id: string }[],
    /** Every attendance row of these subscribers, across all events. */
    attendanceHistory: [] as { subscriber_id: string }[],
  },
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(() => Promise.resolve(state.session)) }));

vi.mock("@/lib/supabase", () => {
  const eventBuilder = {
    select: vi.fn(() => eventBuilder),
    eq: vi.fn(() => eventBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.eventResponse)),
  };
  function historyBuilder(rows: () => unknown[]) {
    const b: Record<string, unknown> = {};
    b.range = (from: number, to: number) =>
      Promise.resolve({ data: rows().slice(from, to + 1), error: null });
    return b;
  }
  const registrationsBuilder = {
    select: vi.fn(() => registrationsBuilder),
    eq: vi.fn(() => registrationsBuilder),
    // `.in(...)` is only used by the all-events history query.
    in: vi.fn(() => historyBuilder(() => state.registrationsHistory)),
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
    in: vi.fn(() => historyBuilder(() => state.attendanceHistory)),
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
      {
        id: REG_1,
        subscriber_id: "sub-1",
        subscriber: { name: "Mario", gender: "male", email: "mario@test.com" },
      },
      {
        id: REG_2,
        subscriber_id: "sub-2",
        subscriber: { name: null, gender: "female", email: "lucia@test.com" },
      },
    ],
    error: null,
  };
  state.attendanceResponse = { data: [], error: null };
  state.registrationsHistory = [
    { subscriber_id: "sub-1" },
    { subscriber_id: "sub-1" },
    { subscriber_id: "sub-1" },
    { subscriber_id: "sub-2" },
  ];
  state.attendanceHistory = [{ subscriber_id: "sub-1" }, { subscriber_id: "sub-1" }];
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

  // The door needs to tell a real guest from someone showing a forwarded
  // screenshot, and the phone is offline, so all of this has to travel in the
  // downloaded list.
  it("carries the guest's email for identification at the door", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    const first = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_1);
    expect(first.email).toBe("mario@test.com");
  });

  it("counts how many nights the guest has signed up for, across all events", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    const first = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_1);
    const second = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_2);
    expect(first.registrationsCount).toBe(3);
    expect(second.registrationsCount).toBe(1);
  });

  it("counts how many nights the guest actually walked in", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    const first = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_1);
    const second = json.guests.find((g: { registrationId: string }) => g.registrationId === REG_2);
    expect(first.attendanceCount).toBe(2);
    expect(second.attendanceCount).toBe(0);
  });

  it("reports zero rather than nothing when a guest has no history yet", async () => {
    state.registrationsHistory = [];
    state.attendanceHistory = [];
    const res = await GET(req(), ctx());
    const json = await res.json();
    expect(json.guests[0].registrationsCount).toBe(0);
    expect(json.guests[0].attendanceCount).toBe(0);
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

  // This used to assert the opposite — no "@" anywhere in the response — because
  // the door phone gets carried around and lent out. Lorenzo overrode that on
  // 2026-09-20: the door needs to identify the person in front of it, and a
  // name alone does not separate two Marios. What is left of the original rule
  // is the boundary that still holds: only the people registered for THIS
  // event, never the subscriber base, and never cached anywhere.
  it("exposes only tonight's registrants, not the wider subscriber base", async () => {
    const res = await GET(req(), ctx());
    const json = await res.json();
    const emails = json.guests.map((g: { email: string | null }) => g.email);
    expect(emails).toEqual(["mario@test.com", "lucia@test.com"]);
  });

  it("keeps the list out of every cache and index", async () => {
    const res = await GET(req(), ctx());
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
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
