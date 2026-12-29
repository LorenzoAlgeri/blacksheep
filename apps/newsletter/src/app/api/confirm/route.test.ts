import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type UpdateSpy = ((payload: Record<string, unknown>) => void) & {
  mock: { calls: unknown[][] };
};

const { state } = vi.hoisted(() => ({
  state: {
    subscriberResult: { data: null as unknown, error: null as unknown },
    updateError: null as unknown,
    updateSpy: null as UpdateSpy | null,
    /** Rows returned by pending_event_intents SELECT */
    intentsResult: { data: [] as unknown[] | null, error: null as unknown },
    /** Rows returned by list_events SELECT for intent processing */
    eventResults: [] as Array<{ data: unknown; error: unknown }>,
    eventResultIndex: 0,
    /** Tracks insert calls into list_event_registrations */
    registrationInsertCalls: [] as unknown[],
    registrationInsertError: null as unknown,
    /** Tracks delete calls on pending_event_intents */
    intentsDeleteCalled: false,
    /** Email send tracking */
    sendCalls: [] as unknown[],
    sendError: null as unknown,
    /** One-shot responses served before sendError; an Error is thrown instead. */
    sendQueue: [] as unknown[],
    /** Second argument of every emails.send call (where the idempotency key lives). */
    sendOptions: [] as unknown[],
    /** Arguments the route handed to renderEventRegistrationEmail. */
    renderCalls: [] as Array<Record<string, unknown>>,
    /** Columns each select() asked for, per table. */
    selectedColumns: [] as Array<{ table: string; columns: string }>,
  },
}));

vi.mock("@/lib/supabase", () => {
  const subscriberBuilder = {
    select: vi.fn((columns: string) => {
      state.selectedColumns.push({ table: "subscribers", columns });
      return subscriberBuilder;
    }),
    eq: vi.fn(() => subscriberBuilder),
    single: vi.fn(() => Promise.resolve(state.subscriberResult)),
    update: vi.fn((payload: Record<string, unknown>) => {
      state.updateSpy?.(payload);
      return {
        eq: vi.fn(() => Promise.resolve({ error: state.updateError })),
      };
    }),
  };

  const intentsSelectBuilder = {
    select: vi.fn(() => intentsSelectBuilder),
    eq: vi.fn(() => Promise.resolve(state.intentsResult)),
  };

  const intentsDeleteBuilder = {
    eq: vi.fn(() => {
      state.intentsDeleteCalled = true;
      return Promise.resolve({ error: null });
    }),
  };

  const eventBuilder = {
    select: vi.fn((columns: string) => {
      state.selectedColumns.push({ table: "list_events", columns });
      return eventBuilder;
    }),
    eq: vi.fn(() => eventBuilder),
    single: vi.fn(() => {
      const idx = state.eventResultIndex;
      state.eventResultIndex = idx + 1;
      return Promise.resolve(state.eventResults[idx] ?? { data: null, error: null });
    }),
  };

  const registrationInsertBuilder = {
    insert: vi.fn((row: unknown) => {
      state.registrationInsertCalls.push(row);
      return Promise.resolve({ error: state.registrationInsertError });
    }),
  };

  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "subscribers") return subscriberBuilder;
        if (table === "pending_event_intents") {
          // Return a builder that supports both select(...) and delete()
          return {
            select: intentsSelectBuilder.select,
            delete: vi.fn(() => intentsDeleteBuilder),
          };
        }
        if (table === "list_events") return eventBuilder;
        if (table === "list_event_registrations") return registrationInsertBuilder;
        throw new Error(`Unexpected table in mock: ${table}`);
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
        const next =
          state.sendQueue.length > 0 ? state.sendQueue.shift() : { error: state.sendError };
        return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
      }),
    },
  }),
}));

vi.mock("@/lib/emails/event-registration", () => ({
  renderEventRegistrationEmail: vi.fn((args: Record<string, unknown>) => {
    state.renderCalls.push(args);
    return "<html>event email</html>";
  }),
}));

let GET: (req: Request) => Promise<Response>;

const VALID_TOKEN = "11111111-2222-4333-8444-555555555555";

beforeEach(async () => {
  vi.resetModules();
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  state.subscriberResult = { data: null, error: null };
  state.updateError = null;
  state.updateSpy = vi.fn() as unknown as UpdateSpy;
  state.intentsResult = { data: [], error: null };
  state.eventResults = [];
  state.eventResultIndex = 0;
  state.registrationInsertCalls = [];
  state.registrationInsertError = null;
  state.intentsDeleteCalled = false;
  state.sendCalls = [];
  state.sendError = null;
  state.sendQueue = [];
  state.sendOptions = [];
  state.renderCalls = [];
  state.selectedColumns = [];
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
});

function makeReq(token?: string): Request {
  const url =
    token === undefined
      ? `http://localhost:3000/api/confirm`
      : `http://localhost:3000/api/confirm?token=${token}`;
  const req = new Request(url);
  // Shim NextRequest.nextUrl so the route can read searchParams.
  Object.defineProperty(req, "nextUrl", { value: new URL(url) });
  return req;
}

function locationOf(res: Response): string {
  return res.headers.get("location") ?? "";
}

describe("GET /api/confirm", () => {
  // --- Original tests (DO NOT BREAK) ---

  it("redirects to ?error=invalid when token is missing", async () => {
    const res = await GET(makeReq());
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("redirects to ?error=invalid when token has wrong format", async () => {
    const res = await GET(makeReq("not-a-uuid"));
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("redirects to ?error=invalid when subscriber not found", async () => {
    state.subscriberResult = { data: null, error: null };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("redirects to ?already=true when subscriber is already confirmed", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "confirmed", token: VALID_TOKEN },
      error: null,
    };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/confirm?already=true");
    // Mail scanners open the link first: the person lands here and still needs
    // a way onto the list.
    expect(locationOf(res)).toContain(`token=${VALID_TOKEN}`);
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("does NOT re-activate a blocked subscriber [SEC-001]", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "blocked", token: VALID_TOKEN },
      error: null,
    };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("does NOT re-confirm an unsubscribed subscriber [SEC-001 whitelist]", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "unsubscribed", token: VALID_TOKEN },
      error: null,
    };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("rejects unknown future statuses (fail-closed) [SEC-001 whitelist]", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "quarantined", token: VALID_TOKEN },
      error: null,
    };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/?error=invalid");
    expect(state.updateSpy).not.toHaveBeenCalled();
  });

  it("confirms an expired subscriber who clicks the old confirmation link", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "expired", token: VALID_TOKEN },
      error: null,
    };
    state.intentsResult = { data: [], error: null };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/confirm");
    expect(locationOf(res)).not.toContain("error=");
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
  });

  it("confirms a pending subscriber and redirects to /newsletter/confirm (no intents)", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "a@b.com", status: "pending", token: VALID_TOKEN },
      error: null,
    };
    state.intentsResult = { data: [], error: null };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(locationOf(res)).toContain("/newsletter/confirm");
    expect(locationOf(res)).not.toContain("error=");
    expect(locationOf(res)).not.toContain("already=");
    expect(locationOf(res)).not.toContain("event=");
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
  });

  // --- New intent-processing tests ---

  it("processes pending event intents after confirmation (redirect with ?event=true)", async () => {
    const eventId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    state.subscriberResult = {
      data: { id: "s1", email: "user@test.com", status: "pending", token: VALID_TOKEN },
      error: null,
    };
    state.intentsResult = {
      data: [{ event_id: eventId }],
      error: null,
    };
    state.eventResults = [
      {
        data: {
          id: eventId,
          title: "BLACK SHEEP Night",
          event_date: "2026-06-01T22:00:00Z",
          venue: "11 Clubroom",
          description: "Party night",
          status: "published",
          registration_deadline: null,
        },
        error: null,
      },
    ];
    const res = await GET(makeReq(VALID_TOKEN));
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
    expect(state.registrationInsertCalls).toHaveLength(1);
    expect(state.sendCalls).toHaveLength(1);
    expect(state.intentsDeleteCalled).toBe(true);
    // The confirm page now also receives the token, so it can offer the
    // optional phone/Instagram step.
    expect(locationOf(res)).toContain("/newsletter/confirm?");
    expect(locationOf(res)).toContain("event=true");
    expect(locationOf(res)).toContain("token=");
  });

  it("skips intents for archived/unpublished events", async () => {
    const eventId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    state.subscriberResult = {
      data: { id: "s1", email: "user@test.com", status: "pending", token: VALID_TOKEN },
      error: null,
    };
    state.intentsResult = {
      data: [{ event_id: eventId }],
      error: null,
    };
    state.eventResults = [
      {
        data: {
          id: eventId,
          title: "Old Party",
          event_date: "2026-06-01T22:00:00Z",
          venue: "Club",
          description: null,
          status: "archived",
          registration_deadline: null,
        },
        error: null,
      },
    ];
    const res = await GET(makeReq(VALID_TOKEN));
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
    expect(state.registrationInsertCalls).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
    expect(state.intentsDeleteCalled).toBe(true);
    // No event processed → standard redirect without ?event=true
    expect(locationOf(res)).toContain("/newsletter/confirm");
    expect(locationOf(res)).not.toContain("event=");
  });

  it("skips intents for events with passed deadline", async () => {
    const eventId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    state.subscriberResult = {
      data: { id: "s1", email: "user@test.com", status: "pending", token: VALID_TOKEN },
      error: null,
    };
    state.intentsResult = {
      data: [{ event_id: eventId }],
      error: null,
    };
    state.eventResults = [
      {
        data: {
          id: eventId,
          title: "Deadline Passed Party",
          event_date: "2026-06-01T22:00:00Z",
          venue: "Club",
          description: null,
          status: "published",
          // Deadline in the past
          registration_deadline: "2020-01-01T00:00:00Z",
        },
        error: null,
      },
    ];
    const res = await GET(makeReq(VALID_TOKEN));
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
    expect(state.registrationInsertCalls).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
    expect(state.intentsDeleteCalled).toBe(true);
    expect(locationOf(res)).toContain("/newsletter/confirm");
    expect(locationOf(res)).not.toContain("event=");
  });

  it("still confirms subscriber even if intent processing throws", async () => {
    state.subscriberResult = {
      data: { id: "s1", email: "user@test.com", status: "pending", token: VALID_TOKEN },
      error: null,
    };
    // Force an error from the intents query
    state.intentsResult = { data: null, error: { message: "DB exploded" } };
    const res = await GET(makeReq(VALID_TOKEN));
    expect(state.updateSpy).toHaveBeenCalledWith(expect.objectContaining({ status: "confirmed" }));
    // Subscriber is confirmed; redirect is standard (graceful degradation)
    expect(locationOf(res)).toContain("/newsletter/confirm");
    expect(locationOf(res)).not.toContain("error=");
  });
});

describe("GET /api/confirm — event email after double opt-in", () => {
  const eventId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const rateLimited = { error: { statusCode: 429, name: "rate_limit_exceeded", message: "slow" } };
  const serverError = { error: { statusCode: 500, name: "internal_server_error", message: "x" } };
  const invalid = { error: { statusCode: 422, name: "validation_error", message: "bad to" } };

  beforeEach(() => {
    // Only the retry back-off is faked; everything else keeps real time.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubEnv("QR_SIGNING_SECRET", "test-qr-secret-that-is-long-enough-000");
    vi.stubEnv("REPLY_TO_EMAIL", "ciao@blacksheep.test");
    state.subscriberResult = {
      data: {
        id: "s1",
        email: "user@test.com",
        name: "Mario",
        status: "pending",
        token: VALID_TOKEN,
      },
      error: null,
    };
    state.intentsResult = { data: [{ event_id: eventId }], error: null };
    state.eventResults = [
      {
        data: {
          id: eventId,
          slug: "monday-club-night",
          title: "BLACK SHEEP Night",
          event_date: "2026-06-01T22:00:00Z",
          venue: "11 Clubroom",
          description: "Party night",
          status: "published",
          registration_deadline: null,
        },
        error: null,
      },
    ];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function confirm(): Promise<Response> {
    const pending = GET(makeReq(VALID_TOKEN));
    await vi.runAllTimersAsync();
    return pending;
  }

  it("puts the door pass link in the email, like the other registration paths", async () => {
    await confirm();

    expect(state.renderCalls).toHaveLength(1);
    expect(state.renderCalls[0].passUrl).toBe(
      `http://localhost:3000/api/events/pass?token=${VALID_TOKEN}&event_slug=monday-club-night`,
    );
  });

  it("leaves the pass link out when the signing secret is not configured", async () => {
    vi.stubEnv("QR_SIGNING_SECRET", "");

    await confirm();

    expect(state.renderCalls[0].passUrl).toBeUndefined();
  });

  it("greets the subscriber by name and sets the reply-to address", async () => {
    await confirm();

    expect(state.renderCalls[0].name).toBe("Mario");
    expect(state.sendCalls[0]).toMatchObject({ replyTo: "ciao@blacksheep.test" });
  });

  it("asks the database for the columns the email now needs (subscriber name, event slug)", async () => {
    await confirm();

    const columnsOf = (table: string) =>
      state.selectedColumns.filter((s) => s.table === table).map((s) => s.columns);
    expect(columnsOf("subscribers")[0]).toMatch(/\bname\b/);
    expect(columnsOf("list_events")[0]).toMatch(/\bslug\b/);
  });

  it("retries a rate-limited send and still reports the event as registered", async () => {
    state.sendQueue = [rateLimited];

    const res = await confirm();

    expect(state.sendCalls).toHaveLength(2);
    expect(locationOf(res)).toContain("event=true");
  });

  it("sends every attempt with the same idempotency key, so a retry cannot duplicate the email", async () => {
    state.sendQueue = [serverError, serverError];

    await confirm();

    expect(state.sendOptions).toEqual(
      Array(3).fill({ idempotencyKey: `confirm-event/s1/${eventId}` }),
    );
  });

  it("does not retry a validation error from Resend", async () => {
    state.sendQueue = [invalid];

    await confirm();

    expect(state.sendCalls).toHaveLength(1);
  });

  it("keeps the registration, cleans the intents and redirects as before when Resend keeps failing", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await confirm();

    expect(state.sendCalls).toHaveLength(3);
    expect(state.registrationInsertCalls).toHaveLength(1);
    expect(state.intentsDeleteCalled).toBe(true);
    expect(locationOf(res)).toContain("/newsletter/confirm?");
    expect(locationOf(res)).toContain("event=true");
  });

  it("logs a definitive failure with attempts and error code, never the full address", async () => {
    state.sendQueue = [serverError, serverError, serverError];
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await confirm();

    expect(errorLog).toHaveBeenCalledTimes(1);
    const [message, details] = errorLog.mock.calls[0];
    expect(message).toContain("[CONFIRM]");
    expect(details).toMatchObject({ attempts: 3, statusCode: 500, code: "internal_server_error" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("user@test.com");
  });

  it("survives a send that throws on every attempt", async () => {
    state.sendQueue = [
      new Error("socket hang up"),
      new Error("socket hang up"),
      new Error("socket hang up"),
    ];
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await confirm();

    expect(state.sendCalls).toHaveLength(3);
    expect(state.intentsDeleteCalled).toBe(true);
    expect(locationOf(res)).toContain("event=true");
  });
});
