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
    insertResponse: { error: null as unknown } as { data?: unknown; error: unknown },
    registrationCountResponse: { count: 0 as number | null, error: null as unknown },
    /** Row found when the person was already on the list. */
    registrationResponse: { data: null as unknown },
    sendResponse: { error: null as unknown },
    /** One-shot responses served before sendResponse; an Error is thrown instead. */
    sendQueue: [] as unknown[],
    sendCalls: [] as unknown[],
    /** Second argument of every emails.send call (where the idempotency key lives). */
    sendOptions: [] as unknown[],
    updatePayloads: [] as Record<string, unknown>[],
    /** Rows inserted into pending_event_intents. */
    intentPayloads: [] as unknown[],
    intentInsertResponse: { error: null as unknown },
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
  const subscriberBuilder = {
    select: vi.fn(() => subscriberBuilder),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
      return subscriberUpdateBuilder;
    }),
    eq: vi.fn(() => subscriberBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
  };
  const countBuilder = {
    select: vi.fn(() => countBuilder),
    // One .eq() is the capacity count; two and maybeSingle() is the row lookup.
    eq: vi.fn(() =>
      Object.assign(Promise.resolve(state.registrationCountResponse), {
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(() => Promise.resolve(state.registrationResponse)),
        })),
      }),
    ),
  };
  const insertBuilder = {
    // The route now asks for the new row's id: .insert(...).select("id").single()
    insert: vi.fn(() => ({
      select: vi.fn(() => ({
        single: vi.fn(() => Promise.resolve(state.insertResponse)),
      })),
    })),
    select: vi.fn(() => countBuilder),
  };
  const intentBuilder = {
    insert: vi.fn((payload: unknown) => {
      state.intentPayloads.push(payload);
      return Promise.resolve(state.intentInsertResponse);
    }),
  };
  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "list_events") return eventBuilder;
        if (table === "subscribers") return subscriberBuilder;
        if (table === "list_event_registrations") return insertBuilder;
        if (table === "pending_event_intents") return intentBuilder;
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
  process.env.QR_SIGNING_SECRET = "test-qr-secret-that-is-long-enough-000";
  vi.stubEnv("NODE_ENV", "test");
  state.eventResponse = { data: null, error: null };
  state.subscriberResponse = { data: null, error: null };
  state.subscriberUpdateResponse = { error: null };
  state.insertResponse = { data: { id: "33333333-3333-4333-8333-333333333333" }, error: null };
  state.registrationCountResponse = { count: 0, error: null };
  state.registrationResponse = { data: null };
  state.sendResponse = { error: null };
  state.sendQueue = [];
  state.sendCalls = [];
  state.sendOptions = [];
  state.updatePayloads = [];
  state.intentPayloads = [];
  state.intentInsertResponse = { error: null };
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
};

const validBody = {
  eventId: validEvent.id,
  email: "user@example.com",
  emailConfirmation: "user@example.com",
  website: "",
};

function makeRequest(body: object, ip = "127.0.0.1"): Request {
  return new Request("http://localhost:3000/api/events/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/events/register", () => {
  it("registers a confirmed subscriber and sends an email (status: registered)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Mario",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "female",
        phone: "+393330000000",
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "1.1.1.1"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      status: "registered",
      eventTitle: validEvent.title,
      eventDate: validEvent.event_date,
      guestName: "Mario",
      passUrl: expect.stringContaining("/api/events/pass?pass="),
    });
    expect(state.sendCalls).toHaveLength(1);
  });

  describe("someone who has not confirmed the email yet", () => {
    const pendingSubscriber = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Mario",
      status: "pending",
      token: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      gender: "male",
      phone: "+393330000000",
      instagram_handle: null,
    };
    const intent = { subscriber_id: pendingSubscriber.id, event_id: validEvent.id };

    beforeEach(() => {
      state.eventResponse = { data: validEvent, error: null };
      state.subscriberResponse = { data: pendingSubscriber, error: null };
    });

    it("keeps the list request for the confirmation, registers nobody and sends no email", async () => {
      const res = await POST(makeRequest(validBody, "1.1.1.2"));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("pending_subscriber");
      expect(state.intentPayloads).toEqual([intent]);
      expect(state.sendCalls).toHaveLength(0);
    });

    it("answers the same when the request was already saved", async () => {
      state.intentInsertResponse = { error: { code: "23505", message: "duplicate" } };
      const res = await POST(makeRequest(validBody, "1.1.2.1"));
      expect(res.status).toBe(200);
      expect((await res.json()).status).toBe("pending_subscriber");
    });

    it("answers 500 instead of promising a place when the request cannot be saved", async () => {
      state.intentInsertResponse = { error: { code: "XX000", message: "down" } };
      const res = await POST(makeRequest(validBody, "1.1.2.2"));
      expect(res.status).toBe(500);
    });

    it("asks for the missing phone, with the request already saved", async () => {
      state.subscriberResponse = { data: { ...pendingSubscriber, phone: null }, error: null };
      const res = await POST(makeRequest(validBody, "1.1.2.3"));
      expect((await res.json()).status).toBe("phone_required");
      expect(state.intentPayloads).toEqual([intent]);
    });

    it("stores the phone and goes back to waiting for the confirmation", async () => {
      state.subscriberResponse = { data: { ...pendingSubscriber, phone: null }, error: null };
      const res = await POST(makeRequest({ ...validBody, phone: "+393331234567" }, "1.1.2.4"));
      expect((await res.json()).status).toBe("pending_subscriber");
      expect(state.updatePayloads).toEqual([{ phone: "+393331234567" }]);
      expect(state.sendCalls).toHaveLength(0);
    });

    it("saves nothing when the list is full", async () => {
      state.eventResponse = { data: { ...validEvent, capacity: 10 }, error: null };
      state.registrationCountResponse = { count: 10, error: null };
      const res = await POST(makeRequest(validBody, "1.1.2.5"));
      expect(res.status).toBe(403);
      expect(state.intentPayloads).toHaveLength(0);
    });
  });

  it("returns no_subscriber when email not in DB and DOES NOT send email", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = { data: null, error: null };
    const res = await POST(makeRequest(validBody, "1.1.1.3"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("no_subscriber");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns no_subscriber for blocked subscribers (anti-enumeration)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "blocked", token: "t" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "1.1.1.4"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("no_subscriber");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns no_subscriber for unsubscribed (no leak of unsubscribed state)", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "unsubscribed", token: "t" },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "1.1.1.10"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("no_subscriber");
    expect(state.sendCalls).toHaveLength(0);
  });

  // The dialog that follows gets screenshotted and shown at the door, so it has
  // to carry a name. Without one, a single screenshot works for a whole group.
  // Lorenzo, 2026-09-20: the pass has to be downloadable from the confirmation
  // screen too, not only from the email.
  it("returns a pass link the confirmation screen can offer", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Mario",
        status: "confirmed",
        token: "tok-1",
        gender: "uomo",
        phone: "+393331112233",
        instagram_handle: null,
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody));
    const body = await res.json();
    expect(body.passUrl).toContain("/api/events/pass?pass=");
  });

  // The subscriber token is the unsubscribe token. Anyone who knows an email
  // can call this endpoint, so that value must never come back in the body.
  it("never puts the subscriber token in the pass link", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Mario",
        status: "confirmed",
        token: "super-secret-subscriber-token",
        gender: "uomo",
        phone: "+393331112233",
        instagram_handle: null,
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody));
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain("super-secret-subscriber-token");
  });

  it("returns the subscriber's name with the registration", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Mario",
        status: "confirmed",
        token: "tok-1",
        gender: "uomo",
        phone: "+393331112233",
        instagram_handle: null,
      },
      error: null,
    };
    const res = await POST(makeRequest(validBody));
    const body = await res.json();
    expect(body.guestName).toBe("Mario");
  });

  it("returns already_registered on UNIQUE violation 23505", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "x",
        name: "M",
        status: "confirmed",
        token: "t",
        gender: "female",
        phone: "+393330000000",
      },
      error: null,
    };
    state.insertResponse = {
      error: { message: "duplicate key", code: "23505" },
    };
    const res = await POST(makeRequest(validBody, "1.1.1.5"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("already_registered");
    expect(body.eventTitle).toBe(validEvent.title);
    expect(body.passEmailSent).toBe(false);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("sends the pass again to someone already registered who asks for it", async () => {
    state.eventResponse = { data: { ...validEvent, slug: "monday-club-night" }, error: null };
    state.subscriberResponse = {
      data: {
        id: "x",
        name: "M",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "female",
        phone: "+393330000000",
      },
      error: null,
    };
    state.insertResponse = { error: { message: "duplicate key", code: "23505" } };
    state.registrationResponse = {
      data: { id: "reg-9", registered_at: "2026-01-01T10:00:00.000Z" },
    };

    const res = await POST(makeRequest(validBody, "1.1.1.55"));
    const body = await res.json();

    expect(body).toMatchObject({ status: "already_registered", passEmailSent: true });
    // The pass goes to the inbox only: anyone can type someone else's address here.
    expect(body.passUrl).toBeUndefined();
    expect(state.sendCalls).toHaveLength(1);
    expect(state.sendCalls[0]).toMatchObject({ to: "user@example.com" });
  });

  it("returns 404 when event not found", async () => {
    state.eventResponse = { data: null, error: { code: "PGRST116" } };
    const res = await POST(makeRequest(validBody, "1.1.1.6"));
    expect(res.status).toBe(404);
  });

  it("returns 404 when event is not published", async () => {
    state.eventResponse = { data: { ...validEvent, status: "draft" }, error: null };
    const res = await POST(makeRequest(validBody, "1.1.1.7"));
    expect(res.status).toBe(404);
  });

  it("returns 200 silent on honeypot trigger (no real registration)", async () => {
    const res = await POST(makeRequest({ ...validBody, website: "http://spam.test" }, "1.1.1.8"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("registered");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns 429 after rate limit hit", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = { data: null, error: null };
    const ip = "rate-test-" + Math.random();
    for (let i = 0; i < 5; i++) {
      const res = await POST(makeRequest(validBody, ip));
      expect(res.status).toBe(200);
    }
    const res = await POST(makeRequest(validBody, ip));
    expect(res.status).toBe(429);
  });

  it("returns 400 when email and emailConfirmation differ", async () => {
    const res = await POST(
      makeRequest({ ...validBody, emailConfirmation: "other@example.com" }, "2.2.2.1"),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 on malformed JSON body", async () => {
    const req = new Request("http://localhost:3000/api/events/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "2.2.2.3",
        origin: "http://localhost:3000",
      },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 403 when origin is not allowed", async () => {
    const req = new Request("http://localhost:3000/api/events/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "2.2.2.4",
        origin: "https://attacker.example",
      },
      body: JSON.stringify(validBody),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 404 when feature flag is disabled", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    vi.resetModules();
    const mod = await import("./route");
    const localPOST = mod.POST as unknown as typeof POST;
    const res = await localPOST(makeRequest(validBody, "2.2.2.5"));
    expect(res.status).toBe(404);
  });

  it("returns gender_required for confirmed subscriber with null gender", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "x", name: "M", status: "confirmed", token: "t", gender: null },
      error: null,
    };
    const res = await POST(makeRequest(validBody, "3.3.3.1"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("gender_required");
    expect(state.sendCalls).toHaveLength(0);
  });

  it("atomically updates gender and registers when gender provided for legacy subscriber", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Maria",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: null,
        // Phone already on file: this test isolates the gender backfill, the
        // phone gate has its own suite below.
        phone: "+393330000000",
      },
      error: null,
    };
    const res = await POST(makeRequest({ ...validBody, gender: "female" }, "3.3.3.2"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("registered");
    expect(state.sendCalls).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Fase 0 — phone gate: an event registration always ends with a phone on file
// ---------------------------------------------------------------------------
describe("POST /api/events/register — phone gate", () => {
  it("asks for a phone when the confirmed subscriber has none", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "sub-1", name: "Mario", status: "confirmed", token: "tok", gender: "male" },
      error: null,
    };

    const res = await POST(makeRequest(validBody, "9.9.9.1"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.status).toBe("phone_required");
  });

  it("stores the supplied phone and completes the registration", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "sub-2", name: "Mario", status: "confirmed", token: "tok", gender: "male" },
      error: null,
    };

    const res = await POST(makeRequest({ ...validBody, phone: "333 123 4567" }, "9.9.9.2"));
    const json = await res.json();

    expect(json.status).toBe("registered");
    expect(state.updatePayloads[0]).toMatchObject({ phone: "+393331234567" });
  });

  it("registers without asking when a phone is already on file", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: {
        id: "sub-3",
        name: "Mario",
        status: "confirmed",
        token: "tok",
        gender: "male",
        phone: "+393339999999",
      },
      error: null,
    };

    const res = await POST(makeRequest(validBody, "9.9.9.3"));
    const json = await res.json();

    expect(json.status).toBe("registered");
    expect(state.updatePayloads.some((u) => "phone" in u)).toBe(false);
  });

  it("stores an instagram handle supplied alongside the phone", async () => {
    state.eventResponse = { data: validEvent, error: null };
    state.subscriberResponse = {
      data: { id: "sub-4", name: "Mario", status: "confirmed", token: "tok", gender: "male" },
      error: null,
    };

    await POST(
      makeRequest({ ...validBody, phone: "3331234567", instagram: "@Mario.Rossi" }, "9.9.9.4"),
    );

    expect(state.updatePayloads[0]).toMatchObject({
      phone: "+393331234567",
      instagram_handle: "mario.rossi",
    });
  });
});

describe("POST /api/events/register — door pass in the email", () => {
  it("includes a pass link pointing at the subscriber token and event slug", async () => {
    process.env.QR_SIGNING_SECRET = "test-qr-secret-that-is-long-enough-000";
    state.eventResponse = { data: { ...validEvent, slug: "monday-club-night" }, error: null };
    state.subscriberResponse = {
      data: {
        id: "sub-pass",
        name: "Mario",
        status: "confirmed",
        token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        gender: "male",
        phone: "+393330000000",
      },
      error: null,
    };

    await POST(makeRequest(validBody, "8.8.8.1"));

    const sent = state.sendCalls[0] as { html: string };
    expect(sent.html).toContain("/api/events/pass?token=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    expect(sent.html).toContain("event_slug=monday-club-night");
  });
});

describe("POST /api/events/register — capacity", () => {
  const fullEvent = { ...validEvent, capacity: 100 };
  const confirmedSubscriber = {
    data: {
      id: "sub-cap",
      name: "Mario",
      status: "confirmed",
      token: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      gender: "male",
      phone: "+393330000000",
    },
    error: null,
  };

  it("turns down a registration once the list is full", async () => {
    state.eventResponse = { data: fullEvent, error: null };
    state.subscriberResponse = confirmedSubscriber;
    state.registrationCountResponse = { count: 100, error: null };

    const res = await POST(makeRequest(validBody, "7.7.7.1"));
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error).toMatch(/piena|esaurit/i);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("still registers while there is room left", async () => {
    state.eventResponse = { data: fullEvent, error: null };
    state.subscriberResponse = confirmedSubscriber;
    state.registrationCountResponse = { count: 99, error: null };

    const res = await POST(makeRequest(validBody, "7.7.7.2"));
    const json = await res.json();

    expect(json.status).toBe("registered");
  });

  it("ignores capacity when the event has none: an open list stays open", async () => {
    state.eventResponse = { data: { ...validEvent, capacity: null }, error: null };
    state.subscriberResponse = confirmedSubscriber;
    state.registrationCountResponse = { count: 5000, error: null };

    const res = await POST(makeRequest(validBody, "7.7.7.3"));
    const json = await res.json();

    expect(json.status).toBe("registered");
  });
});

describe("POST /api/events/register — email delivery", () => {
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

    const res = await register("6.6.6.1");
    const json = await res.json();

    expect(state.sendCalls).toHaveLength(2);
    expect(json.status).toBe("registered");
  });

  it("sends every attempt with the same idempotency key, so a retry cannot duplicate the pass", async () => {
    state.sendQueue = [serverError, serverError];

    await register("6.6.6.2");

    expect(state.sendOptions).toHaveLength(3);
    expect(state.sendOptions).toEqual(
      Array(3).fill({ idempotencyKey: `event-pass/${registrationId}` }),
    );
  });

  it("does not retry a validation error from Resend", async () => {
    state.sendQueue = [invalid];

    const res = await register("6.6.6.3");

    expect(state.sendCalls).toHaveLength(1);
    expect((await res.json()).status).toBe("registered");
  });

  it("keeps the registration and the unchanged answer when Resend keeps failing", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await register("6.6.6.4");
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toMatchObject({
      status: "registered",
      eventTitle: validEvent.title,
      guestName: "Mario",
      passUrl: expect.stringContaining("/api/events/pass?pass="),
    });
    expect(state.sendCalls).toHaveLength(3);
  });

  it("logs a definitive failure with attempts and error code, never the full address", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await register("6.6.6.5");

    expect(errorLog).toHaveBeenCalledTimes(1);
    const [message, details] = errorLog.mock.calls[0];
    expect(message).toContain("[EVENTS_REGISTER]");
    expect(details).toMatchObject({ attempts: 3, statusCode: 500, code: "internal_server_error" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("user@example.com");
  });

  it("survives a send that throws on every attempt", async () => {
    state.sendQueue = [
      new Error("socket hang up"),
      new Error("socket hang up"),
      new Error("socket hang up"),
    ];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await register("6.6.6.6");

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("registered");
    expect(state.sendCalls).toHaveLength(3);
  });

  it("does not log anything when the email goes out", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await register("6.6.6.7");

    expect(errorLog).not.toHaveBeenCalled();
  });

  it("falls back to a subscriber+event key when the insert returns no row id", async () => {
    state.insertResponse = { data: null, error: null };

    await register("6.6.6.8");

    expect(state.sendOptions).toEqual([
      { idempotencyKey: `event-pass/${subscriberId}/${validEvent.id}` },
    ]);
  });
});
