import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("next/server", () => ({
  NextRequest: class MockNextRequest extends Request {
    constructor(input: string | URL, init?: RequestInit) {
      super(input, init);
    }
  },
}));

const { state } = vi.hoisted(() => ({
  state: {
    subscriberResponse: { data: null as unknown },
    eventResponse: { data: null as unknown },
    insertResponse: { data: { id: "33333333-3333-4333-8333-333333333333" }, error: null } as {
      data?: unknown;
      error: unknown;
    },
    /** Row found when the person was already on the list. */
    registrationResponse: { data: null as unknown },
    updatePayloads: [] as Record<string, unknown>[],
    sendResponse: { error: null as unknown },
    sendCalls: [] as Record<string, unknown>[],
    sendOptions: [] as unknown[],
  },
}));

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn((args: Record<string, unknown>, options?: unknown) => {
        state.sendCalls.push(args);
        state.sendOptions.push(options);
        return Promise.resolve(state.sendResponse);
      }),
    },
  }),
}));

vi.mock("@/lib/supabase", () => {
  const subscriberUpdateBuilder = {
    eq: vi.fn(() => Promise.resolve({ error: null })),
  };
  const subscriberBuilder = {
    select: vi.fn(() => subscriberBuilder),
    eq: vi.fn(() => subscriberBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
      return subscriberUpdateBuilder;
    }),
  };
  const eventBuilder = {
    select: vi.fn(() => eventBuilder),
    eq: vi.fn(() => eventBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.eventResponse)),
  };
  const registrationLookup = {
    eq: vi.fn(() => registrationLookup),
    maybeSingle: vi.fn(() => Promise.resolve(state.registrationResponse)),
  };
  const insertBuilder = {
    insert: vi.fn(() => ({
      select: vi.fn(() => ({ single: vi.fn(() => Promise.resolve(state.insertResponse)) })),
    })),
    select: vi.fn(() => registrationLookup),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "subscribers") return subscriberBuilder;
        if (table === "list_events") return eventBuilder;
        if (table === "list_event_registrations") return insertBuilder;
        throw new Error(`Unexpected table: ${table}`);
      }),
    }),
  };
});

let GET: (req: Request) => Promise<Response>;
let POST: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules();
  process.env.BLACKSHEEP_LIST_ENABLED = "true";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  state.subscriberResponse = { data: null };
  state.eventResponse = { data: null };
  process.env.QR_SIGNING_SECRET = "test-qr-secret-that-is-long-enough-000";
  state.insertResponse = { data: { id: "33333333-3333-4333-8333-333333333333" }, error: null };
  state.registrationResponse = { data: null };
  state.updatePayloads = [];
  state.sendResponse = { error: null };
  state.sendCalls = [];
  state.sendOptions = [];
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
  POST = mod.POST as unknown as typeof POST;
});

const VALID_TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VALID_SLUG = "monday-club-night-may";
const PUBLISHED_EVENT = {
  id: "evt-1",
  slug: VALID_SLUG,
  title: "Monday Club Night",
  event_date: "2026-12-28T22:00:00.000Z",
  venue: "11 Clubroom",
  description: null,
  status: "published",
};

function makeRequest(token: string, slug: string): Request {
  return new Request(
    `http://localhost:3000/api/events/register-from-email?token=${token}&event_slug=${slug}`,
  );
}

describe("GET /api/events/register-from-email", () => {
  it("inserts registration and redirects to status=ok on confirmed token + published event", async () => {
    state.subscriberResponse = {
      data: { id: "sub-1", status: "confirmed", gender: "male", phone: "+393330000000" },
    };
    state.eventResponse = { data: PUBLISHED_EVENT };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain(`/${VALID_SLUG}/registered?status=ok`);
  });

  it("redirects to status=already on UNIQUE violation 23505", async () => {
    state.subscriberResponse = {
      data: { id: "sub-1", status: "confirmed", gender: "male", phone: "+393330000000" },
    };
    state.eventResponse = { data: PUBLISHED_EVENT };
    state.insertResponse = { error: { code: "23505" } };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=already");
  });

  it("redirects to status=invalid when token belongs to pending subscriber", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "pending" } };
    state.eventResponse = { data: PUBLISHED_EVENT };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=invalid");
  });

  it("redirects to status=invalid when token does not exist", async () => {
    state.subscriberResponse = { data: null };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=invalid");
  });

  it("redirects to status=invalid when token format is malformed", async () => {
    const res = await GET(makeRequest("not-a-uuid", VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=invalid");
  });

  it("redirects to status=event_unavailable when event is not published", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed" } };
    state.eventResponse = { data: { id: "evt-1", status: "draft" } };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=event_unavailable");
  });

  it("redirects to status=event_unavailable when event does not exist", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed" } };
    state.eventResponse = { data: null };
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.headers.get("location")).toContain("status=event_unavailable");
  });

  it("returns 404 when feature flag is off", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    vi.resetModules();
    const mod = await import("./route");
    const localGET = mod.GET as unknown as typeof GET;
    const res = await localGET(makeRequest(VALID_TOKEN, VALID_SLUG));
    expect(res.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Fase 0 — the email link must also end with a phone on file
// ---------------------------------------------------------------------------
function makePostRequest(body: object): Request {
  return new Request("http://localhost:3000/api/events/register-from-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("register-from-email — phone gate", () => {
  it("redirects to phone_required when the subscriber has no phone", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed", gender: "male" } };
    state.eventResponse = { data: PUBLISHED_EVENT };

    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toContain("status=phone_required");
    expect(res.headers.get("location")).toContain(`token=${VALID_TOKEN}`);
  });

  it("POST stores the phone and registers", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed", gender: "male" } };
    state.eventResponse = { data: PUBLISHED_EVENT };

    const res = await POST(
      makePostRequest({ token: VALID_TOKEN, event_slug: VALID_SLUG, phone: "333 123 4567" }),
    );
    const json = await res.json();

    expect(json.status).toBe("ok");
    expect(state.updatePayloads[0]).toMatchObject({ phone: "+393331234567" });
  });

  it("POST accepts gender and phone together for a legacy subscriber", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed" } };
    state.eventResponse = { data: PUBLISHED_EVENT };

    const res = await POST(
      makePostRequest({
        token: VALID_TOKEN,
        event_slug: VALID_SLUG,
        gender: "female",
        phone: "3331234567",
        instagram: "@Mario.Rossi",
      }),
    );
    const json = await res.json();

    expect(json.status).toBe("ok");
    expect(state.updatePayloads[0]).toMatchObject({
      gender: "female",
      phone: "+393331234567",
      instagram_handle: "mario.rossi",
    });
  });

  it("POST answers phone_required when the phone is still missing", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed" } };
    state.eventResponse = { data: PUBLISHED_EVENT };

    const res = await POST(
      makePostRequest({ token: VALID_TOKEN, event_slug: VALID_SLUG, gender: "female" }),
    );
    const json = await res.json();

    expect(json.status).toBe("phone_required");
  });

  it("POST rejects an unparsable phone", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "confirmed", gender: "male" } };
    state.eventResponse = { data: PUBLISHED_EVENT };

    const res = await POST(
      makePostRequest({ token: VALID_TOKEN, event_slug: VALID_SLUG, phone: "chiamami" }),
    );

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// The newsletter button used to register people without ever emailing them:
// on a big list that is most of the list waiting for a pass nobody sent.
// ---------------------------------------------------------------------------
describe("register-from-email — the pass is actually sent", () => {
  const fullSubscriber = {
    id: "sub-1",
    email: "mario@example.com",
    name: "Mario",
    status: "confirmed",
    gender: "male",
    phone: "+393330000000",
  };

  beforeEach(() => {
    state.subscriberResponse = { data: fullSubscriber };
    state.eventResponse = { data: PUBLISHED_EVENT };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("emails the pass after a one-click registration", async () => {
    await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    expect(state.sendCalls).toHaveLength(1);
    expect(state.sendCalls[0]).toMatchObject({
      to: "mario@example.com",
      subject: "Sei in lista — Monday Club Night",
    });
    expect(String(state.sendCalls[0].html)).toContain(
      `/api/events/pass?token=${VALID_TOKEN}&amp;event_slug=${VALID_SLUG}`,
    );
    expect(state.sendOptions[0]).toEqual({
      idempotencyKey: "event-pass/33333333-3333-4333-8333-333333333333",
    });
  });

  it("offers the pass on the landing page, without the subscriber token in the URL", async () => {
    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));
    const location = res.headers.get("location")!;

    expect(location).toContain("status=ok");
    expect(new URL(location).searchParams.get("pass")).toBeTruthy();
    expect(location).not.toContain(VALID_TOKEN);
  });

  it("emails the pass after the phone/gender step too", async () => {
    state.subscriberResponse = { data: { ...fullSubscriber, phone: null } };

    const res = await POST(
      makePostRequest({ token: VALID_TOKEN, event_slug: VALID_SLUG, phone: "333 123 4567" }),
    );
    const json = await res.json();

    expect(json).toMatchObject({ status: "ok", passUrl: expect.stringContaining("pass?pass=") });
    expect(state.sendCalls).toHaveLength(1);
  });

  it("does not email anyone who still has to give a phone number", async () => {
    state.subscriberResponse = { data: { ...fullSubscriber, phone: null } };

    await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    expect(state.sendCalls).toHaveLength(0);
  });

  it("sends the pass again to someone already on the list", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T18:00:00.000Z"));
    state.insertResponse = { data: null, error: { code: "23505" } };
    state.registrationResponse = {
      data: {
        id: "99999999-9999-4999-8999-999999999999",
        registered_at: "2026-12-27T10:00:00.000Z",
      },
    };

    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    expect(res.headers.get("location")).toContain("status=already");
    expect(new URL(res.headers.get("location")!).searchParams.get("pass")).toBeTruthy();
    expect(state.sendCalls).toHaveLength(1);
  });

  it("does not duplicate the email when a mail scanner opens the link before the person", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T18:00:05.000Z"));
    state.insertResponse = { data: null, error: { code: "23505" } };
    state.registrationResponse = {
      data: {
        id: "99999999-9999-4999-8999-999999999999",
        registered_at: "2026-12-28T18:00:00.000Z",
      },
    };

    await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    // Same key as the first send: Resend drops the second one by itself.
    expect(state.sendOptions).toEqual([
      { idempotencyKey: "event-pass/99999999-9999-4999-8999-999999999999" },
    ]);
  });

  it("keeps the registration when the email fails", async () => {
    state.sendResponse = { error: { statusCode: 422, name: "validation_error" } };
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await GET(makeRequest(VALID_TOKEN, VALID_SLUG));

    expect(res.headers.get("location")).toContain("status=ok");
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("mario@example.com");
  });
});
