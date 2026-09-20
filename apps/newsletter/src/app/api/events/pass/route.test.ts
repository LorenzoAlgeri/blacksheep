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
    subscriberResponse: { data: null as unknown, error: null as unknown },
    eventResponse: { data: null as unknown, error: null as unknown },
    registrationResponse: { data: null as unknown, error: null as unknown },
  },
}));

vi.mock("@/lib/supabase", () => {
  const subscriberBuilder = {
    select: vi.fn(() => subscriberBuilder),
    eq: vi.fn(() => subscriberBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
  };
  const eventBuilder = {
    select: vi.fn(() => eventBuilder),
    eq: vi.fn(() => eventBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.eventResponse)),
  };
  const registrationBuilder = {
    select: vi.fn(() => registrationBuilder),
    eq: vi.fn(() => registrationBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.registrationResponse)),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "subscribers") return subscriberBuilder;
        if (table === "list_events") return eventBuilder;
        if (table === "list_event_registrations") return registrationBuilder;
        throw new Error(`Unexpected table: ${table}`);
      }),
    }),
  };
});

let GET: (req: Request) => Promise<Response>;

const TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SLUG = "monday-club-night";
const REG_ID = "33333333-3333-4333-8333-333333333333";
const SECRET = "test-qr-secret-that-is-long-enough-000";

/** The credential the confirmation screen uses: the pass's own signed token. */
function makePassRequest(passToken: string): Request {
  const url = new URL("http://localhost:3000/api/events/pass");
  url.searchParams.set("pass", passToken);
  return new Request(url);
}

function makeRequest(token = TOKEN, slug = SLUG): Request {
  const url = new URL("http://localhost:3000/api/events/pass");
  url.searchParams.set("token", token);
  url.searchParams.set("event_slug", slug);
  return new Request(url);
}

beforeEach(async () => {
  vi.resetModules();
  process.env.BLACKSHEEP_LIST_ENABLED = "true";
  process.env.QR_SIGNING_SECRET = "test-qr-secret-that-is-long-enough-000";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  state.subscriberResponse = {
    data: { id: "sub-1", name: "Mario", status: "confirmed" },
    error: null,
  };
  state.eventResponse = {
    data: {
      id: "evt-1",
      title: "Monday Night",
      event_date: "2026-09-14T21:00:00.000Z",
      venue: "11 Clubroom",
      status: "published",
    },
    error: null,
  };
  state.registrationResponse = {
    data: { id: REG_ID, event_id: "evt-1", subscriber_id: "sub-1" },
    error: null,
  };
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
});

describe("GET /api/events/pass", () => {
  it("returns a PDF for a confirmed subscriber registered to the event", async () => {
    const res = await GET(makeRequest());

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/pdf");
    const body = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(body.slice(0, 4))).toBe("%PDF");
  });

  it("names the file after the event, so a phone download is recognisable", async () => {
    const res = await GET(makeRequest());
    expect(res.headers.get("content-disposition")).toContain(`pass-${SLUG}`);
  });

  it("is not cached or indexed: a pass is personal", async () => {
    const res = await GET(makeRequest());
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("refuses a subscriber who is not registered to that event", async () => {
    state.registrationResponse = { data: null, error: null };
    const res = await GET(makeRequest());
    expect(res.status).toBe(404);
  });

  it("refuses a subscriber who never confirmed", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "pending" }, error: null };
    const res = await GET(makeRequest());
    expect(res.status).toBe(404);
  });

  it("refuses an unknown token", async () => {
    state.subscriberResponse = { data: null, error: null };
    const res = await GET(makeRequest());
    expect(res.status).toBe(404);
  });

  it("refuses an event that is not published", async () => {
    state.eventResponse = { data: { id: "evt-1", status: "draft" }, error: null };
    const res = await GET(makeRequest());
    expect(res.status).toBe(404);
  });

  it("rejects a malformed token without touching the database", async () => {
    const res = await GET(makeRequest("not-a-uuid"));
    expect(res.status).toBe(400);
  });

  it("fails loudly when the signing secret is missing, instead of issuing a forgeable pass", async () => {
    delete process.env.QR_SIGNING_SECRET;
    const res = await GET(makeRequest());
    expect(res.status).toBe(500);
  });

  it("404s when the list feature is off", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    const res = await GET(makeRequest());
    expect(res.status).toBe(404);
  });

  // The confirmation screen is in the browser, so it cannot use the link the
  // email uses: that one carries the subscriber token, which is the same value
  // that unsubscribes them. It uses the pass's own signed token instead, which
  // grants exactly one thing — this pass — and nothing else.
  it("issues the pass against the signed pass token, with no subscriber token", async () => {
    const res = await GET(makePassRequest(signCheckinToken(REG_ID, SECRET)));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/pdf");
  });

  it("refuses a pass token whose signature does not hold", async () => {
    const forged = signCheckinToken(REG_ID, "a-different-secret-entirely-000000").replace(
      /^BS1/,
      "BS1",
    );
    const res = await GET(makePassRequest(forged));
    expect(res.status).toBe(404);
  });

  it("refuses a malformed pass token", async () => {
    const res = await GET(makePassRequest("BS1.not-a-real-token.nope"));
    expect(res.status).toBe(404);
  });

  it("refuses when the registration behind the token is gone", async () => {
    state.registrationResponse = { data: null, error: null };
    const res = await GET(makePassRequest(signCheckinToken(REG_ID, SECRET)));
    expect(res.status).toBe(404);
  });

  it("refuses when the event is no longer published", async () => {
    state.eventResponse = {
      data: { id: "evt-1", title: "x", event_date: "2026-09-14", venue: "y", status: "draft" },
      error: null,
    };
    const res = await GET(makePassRequest(signCheckinToken(REG_ID, SECRET)));
    expect(res.status).toBe(404);
  });

  it("still serves the links already sent by email", async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(200);
  });

  it("refuses a request with neither credential", async () => {
    const res = await GET(new Request("http://localhost:3000/api/events/pass"));
    expect(res.status).toBe(400);
  });
});
