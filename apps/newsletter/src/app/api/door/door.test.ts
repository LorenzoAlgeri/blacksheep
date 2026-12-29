// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { signDoorToken } from "@/lib/door-token";
import { signCheckinToken } from "@/lib/qr-token";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const EVENT = "55555555-5555-4555-8555-555555555555";
const OTHER_EVENT = "66666666-6666-4666-8666-666666666666";
const REG = "11111111-1111-4111-8111-111111111111";
const OTHER_REG = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  selects: [] as string[],
  inserts: [] as { table: string; rows: Record<string, unknown>[] }[],
}));

// A tiny in-memory database: filters really filter, so a query that forgets the
// event would return the other night's guests and fail the test.
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    from(table: string) {
      let rows = [...(db.tables[table] ?? [])];
      const query = {
        select(columns: string) {
          db.selects.push(`${table}: ${columns}`);
          return query;
        },
        eq(column: string, value: unknown) {
          rows = rows.filter((row) => row[column] === value);
          return query;
        },
        in(column: string, values: unknown[]) {
          rows = rows.filter((row) => values.includes(row[column]));
          return query;
        },
        range: async (from: number, to: number) => ({
          data: rows.slice(from, to + 1),
          error: null,
        }),
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        insert: async (added: Row[]) => {
          db.inserts.push({ table, rows: added });
          return { error: null };
        },
        then: (resolve: (value: unknown) => unknown) =>
          Promise.resolve({ data: rows, error: null }).then(resolve),
      };
      return query;
    },
  }),
}));

import { GET as guestlist } from "./guestlist/route";
import { POST as checkin } from "./checkin/route";

const inAnHour = () => new Date(Date.now() + 3_600_000);
const link = (eventId = EVENT, expiresAt = inAnHour()) =>
  signDoorToken({ eventId, expiresAt }, SECRET);

const SITE = "https://newsletter.example.com";
let ip = 0;
function headers(token: string | null, extra: Record<string, string> = {}) {
  return {
    ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    origin: SITE,
    "x-forwarded-for": `10.0.0.${ip}`,
    ...extra,
  };
}
const getList = (token: string | null) =>
  guestlist(new NextRequest(`${SITE}/api/door/guestlist`, { headers: headers(token) }));
const postScans = (token: string | null, scans: unknown, extra = {}) =>
  checkin(
    new NextRequest(`${SITE}/api/door/checkin`, {
      method: "POST",
      headers: headers(token, extra),
      body: JSON.stringify({ scans }),
    }),
  );
const pass = (registration = REG) => ({ token: signCheckinToken(registration, SECRET) });

beforeEach(() => {
  ip += 1;
  vi.stubEnv("QR_SIGNING_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", `${SITE}/newsletter`);
  db.selects = [];
  db.inserts = [];
  const subscriber = {
    name: "Mario",
    email: "mario@example.com",
    gender: "male",
    phone: "+390000000000",
  };
  db.tables = {
    list_events: [
      { id: EVENT, title: "Monday", status: "published", event_date: "2027-01-04T22:00:00Z" },
      { id: OTHER_EVENT, title: "Other", status: "published", event_date: "2027-01-11T22:00:00Z" },
    ],
    list_event_registrations: [
      { id: REG, event_id: EVENT, subscriber_id: "s1", subscriber },
      {
        id: OTHER_REG,
        event_id: OTHER_EVENT,
        subscriber_id: "s2",
        subscriber: { ...subscriber, name: "Giulia" },
      },
    ],
    event_attendance: [],
  };
});

describe("who may use the door API", () => {
  const cases: [string, () => string | null, number, string][] = [
    ["no link", () => null, 401, "invalid"],
    ["a made-up link", () => "DP1.x.y.z", 401, "invalid"],
    ["a guest's pass used as a link", () => signCheckinToken(EVENT, SECRET), 401, "invalid"],
    ["an expired link", () => link(EVENT, new Date(Date.now() - 1000)), 401, "expired"],
    ["a link for an event that is gone", () => link(REG), 401, "invalid"],
  ];

  it.each(cases)("refuses %s", async (_name, token, status, code) => {
    for (const res of [await getList(token()), await postScans(token(), [pass()])]) {
      expect(res.status).toBe(status);
      expect((await res.json()).code).toBe(code);
    }
    expect(db.inserts).toEqual([]);
  });

  it("closes every link of the night when the event is archived", async () => {
    db.tables.list_events[0].status = "archived";
    for (const res of [await getList(link()), await postScans(link(), [pass()])]) {
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("closed");
    }
    expect(db.inserts).toEqual([]);
  });

  it("answers 500, not an open door, when the signing secret is missing", async () => {
    const token = link();
    vi.stubEnv("QR_SIGNING_SECRET", "");
    expect((await getList(token)).status).toBe(500);
    expect((await postScans(token, [pass()])).status).toBe(500);
  });
});

describe("GET /api/door/guestlist", () => {
  it("returns tonight's names and nothing else about the guests", async () => {
    const res = await getList(link());
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text).guests).toEqual([
      {
        registrationId: REG,
        token: signCheckinToken(REG, SECRET),
        name: "Mario",
        gender: null,
        email: null,
        registrationsCount: null,
        attendanceCount: null,
        attendedAt: null,
      },
    ]);
    expect(text).not.toContain("Giulia");
    expect(text).not.toContain("@");
  });

  it("does not even ask the database for emails", async () => {
    await getList(link());
    const query = db.selects.find((s) => s.startsWith("list_event_registrations"));
    expect(query).toContain("name");
    expect(query).not.toMatch(/email|gender|phone/);
  });

  it("is never cached", async () => {
    expect((await getList(link())).headers.get("cache-control")).toContain("no-store");
  });
});

describe("POST /api/door/checkin", () => {
  it("records the entry, signed as the door", async () => {
    const res = await postScans(link(), [pass()]);
    expect(res.status).toBe(200);
    expect((await res.json()).results[0].status).toBe("ok");
    expect(db.inserts).toEqual([
      {
        table: "event_attendance",
        rows: [{ event_id: EVENT, subscriber_id: "s1", marked_by: "porta" }],
      },
    ]);
  });

  it("does not let in a pass for another night", async () => {
    const res = await postScans(link(), [pass(OTHER_REG)]);
    expect((await res.json()).results[0].status).toBe("unknown");
    expect(db.inserts).toEqual([]);
  });

  it("refuses a request that comes from another site", async () => {
    const res = await postScans(link(), [pass()], { origin: "https://evil.example.com" });
    expect(res.status).toBe(403);
    expect(db.inserts).toEqual([]);
  });

  it("keeps up with a busy door: one request per guest, all from the same wifi", async () => {
    for (let i = 0; i < 120; i++) {
      expect((await postScans(link(), [pass()])).status).toBe(200);
    }
  });

  it("refuses a malformed body", async () => {
    expect((await postScans(link(), [])).status).toBe(400);
  });
});
