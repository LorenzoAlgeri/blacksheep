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
    eventResponse: { data: null as unknown, error: null as unknown },
    subscriberResponse: { data: null as unknown, error: null as unknown },
    subscriberUpdateResponse: { error: null as unknown },
    upsertResponse: { data: null as unknown, error: null as unknown },
    intentInsertResponse: { error: null as unknown },
    registrationInsertResponse: { error: null as unknown } as { data?: unknown; error: unknown },
    registrationCountResponse: { count: 0 as number | null, error: null as unknown },
    /** Row found when the person was already on the list. */
    registrationResponse: { data: null as unknown },
    siteConfigResponse: { data: null as unknown, error: null as unknown },
    sendResponse: { error: null as unknown },
    /** One-shot responses served before sendResponse; an Error is thrown instead. */
    sendQueue: [] as unknown[],
    sendCalls: [] as unknown[],
    /** Second argument of every emails.send call (where the idempotency key lives). */
    sendOptions: [] as unknown[],
    upsertPayloads: [] as Record<string, unknown>[],
    updatePayloads: [] as Record<string, unknown>[],
  },
}));

vi.mock("@/lib/supabase", () => {
  const eventBuilder = {
    select: vi.fn(() => eventBuilder),
    eq: vi.fn(() => eventBuilder),
    single: vi.fn(() => Promise.resolve(state.eventResponse)),
  };
  const subscriberUpdateBuilder = {
    eq: vi.fn(() => Promise.resolve(state.subscriberUpdateResponse)),
  };
  const subscriberSelectBuilder = {
    select: vi.fn(() => subscriberSelectBuilder),
    eq: vi.fn(() => subscriberSelectBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
  };
  const subscriberUpsertBuilder = {
    select: vi.fn(() => subscriberUpsertBuilder),
    single: vi.fn(() => Promise.resolve(state.upsertResponse)),
  };
  const subscriberBuilder = {
    select: vi.fn(() => subscriberSelectBuilder),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
      return subscriberUpdateBuilder;
    }),
    eq: vi.fn(() => subscriberSelectBuilder),
    upsert: vi.fn((payload: unknown) => {
      state.upsertPayloads.push(payload as Record<string, unknown>);
      return subscriberUpsertBuilder;
    }),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
  };
  const intentInsertBuilder = {
    insert: vi.fn(() => Promise.resolve(state.intentInsertResponse)),
  };
  const registrationCountBuilder = {
    select: vi.fn(() => registrationCountBuilder),
    // One .eq() is the capacity count; two and maybeSingle() is the row lookup.
    eq: vi.fn(() =>
      Object.assign(Promise.resolve(state.registrationCountResponse), {
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve(state.registrationResponse)),
        })),
      }),
    ),
  };
  const registrationInsertBuilder = {
    insert: vi.fn(() => ({
      select: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve(state.registrationInsertResponse)),
      })),
    })),
    select: vi.fn(() => registrationCountBuilder),
  };
  const siteConfigBuilder = {
    select: vi.fn(() => siteConfigBuilder),
    eq: vi.fn(() => siteConfigBuilder),
    single: vi.fn(() => Promise.resolve(state.siteConfigResponse)),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "list_events") return eventBuilder;
        if (table === "subscribers") return subscriberBuilder;
        if (table === "pending_event_intents") return intentInsertBuilder;
        if (table === "list_event_registrations") return registrationInsertBuilder;
        if (table === "site_config") return siteConfigBuilder;
        throw new Error(`Unexpected table: ${table}`);
      }),
    }),
  };
});

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn((args: unknown, options?: unknown) => {
        state.sendCalls.push(args);
        state.sendOptions.push(options);
        const next = state.sendQueue.length > 0 ? state.sendQueue.shift() : state.sendResponse;
        return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
      }),
    },
  }),
}));

let POST: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules();
  process.env.BLACKSHEEP_LIST_ENABLED = "true";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  vi.stubEnv("NODE_ENV", "test");
  state.eventResponse = { data: null, error: null };
  state.subscriberResponse = { data: null, error: null };
  state.subscriberUpdateResponse = { error: null };
  state.upsertResponse = { data: null, error: null };
  state.intentInsertResponse = { error: null };
  state.registrationInsertResponse = {
    data: { id: "33333333-3333-4333-8333-333333333333" },
    error: null,
  };
  state.registrationCountResponse = { count: 0, error: null };
  state.registrationResponse = { data: null };
  state.siteConfigResponse = {
    data: { tagline: "EVERY MONDAY", venue: "11 Clubroom" },
    error: null,
  };
  state.sendResponse = { error: null };
  state.sendQueue = [];
  state.sendCalls = [];
  state.sendOptions = [];
  state.upsertPayloads = [];
  state.updatePayloads = [];
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

const validEvent = {
  id: "55555555-5555-4555-8555-555555555555",
  title: "BLACK SHEEP Night",
  event_date: "2026-05-15T19:00:00.000Z",
  venue: "11 Clubroom",
  description: "Lista ingresso",
  status: "published",
  registration_deadline: null,
};

const validBody = {
  eventId: validEvent.id,
  email: "newuser@example.com",
  name: "Mario",
  gender: "male" as const,
  phone: "333 123 4567",
  consentVersion: "v1.0" as const,
  website: "",
};

function makeRequest(body: object, ip = "127.0.0.1"): Request {
  return new Request("http://localhost:3000/api/events/register-and-subscribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/events/register-and-subscribe", () => {
  it("returns 404 when BLACKSHEEP_LIST_ENABLED is not true", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    vi.resetModules();
    const mod = await import("./route");
    const localPOST = mod.POST as unknown as typeof POST;
    const res = await localPOST(makeRequest(validBody, "10.0.0.1"));
    expect(res.status).toBe(404);
  });

  it("returns 403 when origin is not allowed", async () => {
    const req = new Request("http://localhost:3000/api/events/register-and-subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.2",
        origin: "https://attacker.example",
      },
      body: JSON.stringify(validBody),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 429 when rate limited", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = { data: null, error: null };
    state.upsertResponse = {
      data: { token: "tok-" },
      error: null,
    };
    const ip = "rate-test-" + Math.random();
    // rateLimitRegisterAndSubscribe allows 3 per minute
    for (let i = 0; i < 3; i++) {
      const res = await POST(makeRequest(validBody, ip));
      expect(res.status).toBe(200);
    }
    const res = await POST(makeRequest(validBody, ip));
    expect(res.status).toBe(429);
  });

  it("returns 400 on malformed JSON body", async () => {
    const req = new Request("http://localhost:3000/api/events/register-and-subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.3",
        origin: "http://localhost:3000",
      },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 on invalid body (missing required fields)", async () => {
    const res = await POST(makeRequest({ email: "bad" }, "10.0.0.4"));
    expect(res.status).toBe(400);
  });

  it("silently accepts honeypot submissions with pending_confirmation", async () => {
    const res = await POST(makeRequest({ ...validBody, website: "http://spam.test" }, "10.0.0.5"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("pending_confirmation");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns pending_confirmation for new subscriber (no existing record)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = { data: null, error: null };
    state.upsertResponse = {
      data: { token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.6"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("pending_confirmation");
    expect(state.sendCalls).toHaveLength(1);
  });

  it("returns no_subscriber for blocked subscriber (anti-enumeration)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "blocked", token: "t", gender: "male" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.7"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("no_subscriber");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns registered for already-confirmed subscriber with gender", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Mario",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "male",
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.8"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("registered");
    expect(body.eventTitle).toBe(validEvent.title);
    expect(body.eventDate).toBe(validEvent.event_date);
    expect(state.sendCalls).toHaveLength(1);
  });

  it("updates gender and registers for confirmed subscriber with null gender", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Maria",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: null,
      },
      error: null,
    };
    // registerAndSubscribeSchema requires gender, so confirmed subscribers
    // without gender get updated atomically and registered directly
    const res = await POST(makeRequest(validBody, "10.0.0.9"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("registered");
    expect(body.eventTitle).toBe(validEvent.title);
    expect(state.sendCalls).toHaveLength(1);
  });

  it("returns pending_confirmation for pending subscriber (re-upsert)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "pending", token: "t", gender: "female" },
      error: null,
    };
    state.upsertResponse = {
      data: { token: "new-token" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.10"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("pending_confirmation");
    expect(state.sendCalls).toHaveLength(1);
  });

  it("returns pending_confirmation for unsubscribed subscriber (re-upsert)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "unsubscribed", token: "t", gender: "male" },
      error: null,
    };
    state.upsertResponse = {
      data: { token: "new-token" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.11"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("pending_confirmation");
    expect(state.sendCalls).toHaveLength(1);
  });

  it("returns 404 when event not found", async () => {
    state.eventResponse = { data: null, error: { code: "PGRST116" } };
    const res = await POST(makeRequest(validBody, "10.0.0.12"));
    expect(res.status).toBe(404);
  });

  it("returns 404 when event is not published", async () => {
    state.eventResponse = {
      data: { ...validEvent, status: "draft" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.13"));
    expect(res.status).toBe(404);
  });

  it("returns 403 when registration deadline has passed", async () => {
    state.eventResponse = {
      data: {
        ...validEvent,
        registration_deadline: "2020-01-01T00:00:00.000Z",
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "10.0.0.14"));
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
// Fase 0 — phone is REQUIRED when registering for an event (decision D1)
// ---------------------------------------------------------------------------
describe("POST /api/events/register-and-subscribe — phone requirement", () => {
  it("rejects a registration with no phone", async () => {
    state.eventResponse = { data: validEvent, error: null };
    const withoutPhone: Record<string, unknown> = { ...validBody };
    delete withoutPhone.phone;
    const res = await POST(makeRequest(withoutPhone));
    expect(res.status).toBe(400);
  });

  it("rejects a registration with an unparsable phone", async () => {
    state.eventResponse = { data: validEvent, error: null };
    const res = await POST(makeRequest({ ...validBody, phone: "chiamami" }));
    expect(res.status).toBe(400);
  });

  it("persists the normalized phone and instagram on the new subscriber", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = { data: null, error: null };
    state.upsertResponse = { data: { id: "sub-1", token: "tok-1" }, error: null };

    await POST(makeRequest({ ...validBody, instagram: "instagram.com/Mario_Rossi" }));

    expect(state.upsertPayloads[0]).toMatchObject({
      phone: "+393331234567",
      instagram_handle: "mario_rossi",
    });
  });

  it("backfills the phone of a confirmed subscriber that has none on file", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "sub-9", name: "Mario", status: "confirmed", token: "tok-9", gender: "male" },
      error: null,
    };

    await POST(makeRequest(validBody));

    expect(state.updatePayloads[0]).toMatchObject({ phone: "+393331234567" });
  });

  it("does not overwrite the phone of a confirmed subscriber that already has one", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "sub-9",
        name: "Mario",
        status: "confirmed",
        token: "tok-9",
        gender: "male",
        phone: "+393339999999",
      },
      error: null,
    };

    await POST(makeRequest(validBody));

    const wrotePhone = state.updatePayloads.some((p) => "phone" in p);
    expect(wrotePhone).toBe(false);
  });
});

describe("POST /api/events/register-and-subscribe — capacity", () => {
  it("turns down a new signup when the list is already full", async () => {
    state.eventResponse = { data: { ...validEvent, capacity: 50 }, error: null };
    state.registrationCountResponse = { count: 50, error: null };

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/piena|esaurit/i);
  });

  it("accepts the signup while there is room", async () => {
    state.eventResponse = { data: { ...validEvent, capacity: 50 }, error: null };
    state.registrationCountResponse = { count: 10, error: null };
    state.upsertResponse = { data: { id: "sub-1", token: "tok-1" }, error: null };

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(json.status).toBe("pending_confirmation");
  });
});

// A re-subscription is a NEW opt-in: it must restart the sunset / follow-up
// cycle, otherwise the cron expires the person (old subscribed_at) before they
// can confirm and the confirm link answers "invalid".
describe("POST /api/events/register-and-subscribe — opt-in cycle restart", () => {
  const FIXED_NOW = "2026-10-07T10:00:00.000Z";
  const staleRow = {
    id: "sub-old",
    name: "Mario",
    token: "tok-old",
    gender: "male",
    subscribed_at: "2025-01-01T00:00:00.000Z",
    follow_up_count: 3,
    follow_up_last_sent_at: "2025-02-01T00:00:00.000Z",
  };

  beforeEach(() => {
    // Only Date is faked: promises and timers keep running for real.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(FIXED_NOW));
    state.eventResponse = { data: validEvent, error: null };
    state.upsertResponse = { data: { id: "sub-1", token: "tok-1" }, error: null };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["a brand-new subscriber", null],
    ["an unsubscribed subscriber", { ...staleRow, status: "unsubscribed" }],
    ["an expired subscriber", { ...staleRow, status: "expired" }],
  ])("restarts the whole cycle for %s", async (_label, existing) => {
    state.subscriberResponse = { data: existing, error: null };

    await POST(makeRequest(validBody, `8.8.0.${Math.random()}`));

    expect(state.upsertPayloads).toHaveLength(1);
    expect(state.upsertPayloads[0]).toMatchObject({
      status: "pending",
      subscribed_at: FIXED_NOW,
      follow_up_count: 0,
      follow_up_last_sent_at: null,
    });
  });

  // Someone already pending keeps their follow-up history: this form needs no
  // login, so if a re-submit zeroed the counters, anyone who knows an address
  // could resubmit it every 49h to make the cron send reminders with no cap.
  // The columns are left OUT of the payload (not set to a value): a column
  // missing from a PostgREST upsert is left as it is in the DB on conflict.
  it("for someone already pending, restarts only subscribed_at and leaves the follow-up counters alone", async () => {
    state.subscriberResponse = { data: { ...staleRow, status: "pending" }, error: null };

    await POST(makeRequest(validBody, `8.8.2.${Math.random()}`));

    expect(state.upsertPayloads).toHaveLength(1);
    const payload = state.upsertPayloads[0];
    expect(payload).toMatchObject({ status: "pending", subscribed_at: FIXED_NOW });
    expect(payload).not.toHaveProperty("follow_up_count");
    expect(payload).not.toHaveProperty("follow_up_last_sent_at");
  });

  // Characterization: these already pass, they guard the rows that must never be
  // rewritten by an opt-in restart.
  it.each([
    ["confirmed", { ...staleRow, status: "confirmed" }],
    ["blocked", { ...staleRow, status: "blocked" }],
  ])("characterization: never restarts the cycle of a %s subscriber", async (_label, existing) => {
    state.subscriberResponse = { data: existing, error: null };

    await POST(makeRequest(validBody, `8.8.1.${Math.random()}`));

    expect(state.upsertPayloads).toHaveLength(0);
    const touchedCycle = state.updatePayloads.some(
      (p) => "subscribed_at" in p || "follow_up_count" in p || "status" in p,
    );
    expect(touchedCycle).toBe(false);
  });
});

describe("POST /api/events/register-and-subscribe — pass email to a confirmed subscriber", () => {
  const registrationId = "33333333-3333-4333-8333-333333333333";
  const subscriberId = "11111111-1111-4111-8111-111111111111";
  const rateLimited = { error: { statusCode: 429, name: "rate_limit_exceeded", message: "slow" } };
  const serverError = { error: { statusCode: 500, name: "internal_server_error", message: "x" } };
  const invalid = { error: { statusCode: 422, name: "validation_error", message: "bad to" } };

  beforeEach(() => {
    // Only the retry back-off is faked; everything else keeps real time.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    state.eventResponse = { data: { ...validEvent, slug: "monday-club-night" }, error: null };
    state.subscriberResponse = {
      data: {
        id: subscriberId,
        name: "Mario",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "male",
        phone: "+393330000000",
      },
      error: null,
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function register(ip: string): Promise<Response> {
    const pending = POST(makeRequest(validBody, ip));
    await vi.runAllTimersAsync();
    return pending;
  }

  it("retries a rate-limited send and still answers registered", async () => {
    state.sendQueue = [rateLimited];

    const res = await register("6.7.0.1");

    expect(state.sendCalls).toHaveLength(2);
    expect((await res.json()).status).toBe("registered");
  });

  it("sends every attempt with the same idempotency key, so a retry cannot duplicate the pass", async () => {
    state.sendQueue = [serverError, serverError];

    await register("6.7.0.2");

    expect(state.sendOptions).toEqual(
      Array(3).fill({ idempotencyKey: `event-pass/${registrationId}` }),
    );
  });

  it("does not retry a validation error from Resend", async () => {
    state.sendQueue = [invalid];

    const res = await register("6.7.0.3");

    expect(state.sendCalls).toHaveLength(1);
    expect((await res.json()).status).toBe("registered");
  });

  it("keeps the registration and the unchanged answer when Resend keeps failing", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await register("6.7.0.4");
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toMatchObject({
      status: "registered",
      eventTitle: validEvent.title,
      guestName: "Mario",
    });
    expect(state.sendCalls).toHaveLength(3);
  });

  it("logs a definitive failure with attempts and error code, never the full address", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await register("6.7.0.5");

    expect(errorLog).toHaveBeenCalledTimes(1);
    const [message, details] = errorLog.mock.calls[0];
    expect(message).toContain("[REGISTER_AND_SUBSCRIBE]");
    expect(details).toMatchObject({ attempts: 3, statusCode: 500, code: "internal_server_error" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("newuser@example.com");
  });

  it("survives a send that throws on every attempt", async () => {
    state.sendQueue = [
      new Error("socket hang up"),
      new Error("socket hang up"),
      new Error("socket hang up"),
    ];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await register("6.7.0.6");

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("registered");
    expect(state.sendCalls).toHaveLength(3);
  });

  it("falls back to a subscriber+event key when the insert returns no row id", async () => {
    state.registrationInsertResponse = { data: null, error: null };

    await register("6.7.0.7");

    expect(state.sendOptions).toEqual([
      { idempotencyKey: `event-pass/${subscriberId}/${validEvent.id}` },
    ]);
  });
});

// ---------------------------------------------------------------------------
// The confirmation email is the first email a new person ever waits for: it
// deserves the same retry the pass email already has.
// ---------------------------------------------------------------------------
describe("POST /api/events/register-and-subscribe — emails that must arrive", () => {
  const rateLimited = { error: { statusCode: 429, name: "rate_limit_exceeded" } };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    state.eventResponse = { data: { ...validEvent, slug: "monday-club-night" }, error: null };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function submit(ip: string): Promise<Response> {
    const pending = POST(makeRequest(validBody, ip));
    await vi.runAllTimersAsync();
    return pending;
  }

  it("retries a rate-limited confirmation email with one idempotency key", async () => {
    state.upsertResponse = { data: { id: "sub-new", token: "tok-new" }, error: null };
    state.sendQueue = [rateLimited];

    const res = await submit("7.7.7.1");

    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(2);
    expect(state.sendOptions[0]).toEqual({ idempotencyKey: expect.any(String) });
    expect(state.sendOptions[1]).toEqual(state.sendOptions[0]);
  });

  it("sends the pass again to a confirmed subscriber already on the list", async () => {
    state.subscriberResponse = {
      data: {
        id: "sub-1",
        name: "Mario",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "male",
        phone: "+393330000000",
      },
      error: null,
    };
    state.registrationInsertResponse = { data: null, error: { code: "23505" } };
    state.registrationResponse = {
      data: { id: "reg-9", registered_at: "2026-01-01T10:00:00.000Z" },
    };

    const body = await (await submit("7.7.7.2")).json();

    expect(body).toMatchObject({ status: "already_registered", passEmailSent: true });
    expect(state.sendCalls).toHaveLength(1);
  });
});
