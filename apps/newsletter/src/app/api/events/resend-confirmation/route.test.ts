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
    siteConfigResponse: { data: null as unknown },
    sendResponse: { error: null as unknown },
    /** One-shot responses served before sendResponse. */
    sendQueue: [] as { error: unknown }[],
    updateResponse: { error: null as unknown },
    sendCalls: [] as unknown[],
    /** Every subscribers.update(): payload plus the .eq() filters chained on it. */
    updates: [] as { payload: Record<string, unknown>; filters: [string, unknown][] }[],
    /** "send" / "update" in the order the route issued them. */
    callOrder: [] as string[],
  },
}));

vi.mock("@/lib/supabase", () => {
  const subscriberBuilder = {
    select: vi.fn(() => subscriberBuilder),
    eq: vi.fn(() => subscriberBuilder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
    single: vi.fn(() => Promise.resolve(state.siteConfigResponse)),
    update: vi.fn((payload: Record<string, unknown>) => {
      const call = { payload, filters: [] as [string, unknown][] };
      state.updates.push(call);
      state.callOrder.push("update");
      const chain = {
        eq: vi.fn((column: string, value: unknown) => {
          call.filters.push([column, value]);
          return chain;
        }),
        // Like the real supabase builder, the chain is awaitable.
        then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(state.updateResponse).then(resolve, reject),
      };
      return chain;
    }),
  };
  return {
    getSupabase: () => ({
      from: vi.fn(() => subscriberBuilder),
    }),
  };
});

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn((args: unknown) => {
        state.sendCalls.push(args);
        state.callOrder.push("send");
        return Promise.resolve(state.sendQueue.shift() ?? state.sendResponse);
      }),
    },
  }),
}));

let POST: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules();
  process.env.BLACKSHEEP_LIST_ENABLED = "true";
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  state.subscriberResponse = { data: null };
  state.siteConfigResponse = { data: null };
  state.sendResponse = { error: null };
  state.sendQueue = [];
  state.updateResponse = { error: null };
  state.sendCalls = [];
  state.updates = [];
  state.callOrder = [];
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

function makeRequest(body: object, ip = "127.0.0.1", email?: string): Request {
  return new Request("http://localhost:3000/api/events/resend-confirmation", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/events/resend-confirmation", () => {
  it("re-sends email for a pending subscriber", async () => {
    state.subscriberResponse = {
      data: { id: "x", name: "Mario", status: "pending", token: "t-pending" },
    };
    const res = await POST(makeRequest({ email: "pending-1@test.com" }, "10.0.0.1"));
    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(1);
  });

  it("retries a rate-limited send instead of telling the person it failed", async () => {
    state.subscriberResponse = {
      data: { id: "x", name: "Mario", status: "pending", token: "t-pending" },
    };
    state.sendQueue = [{ error: { statusCode: 429, name: "rate_limit_exceeded" } }];
    const res = await POST(makeRequest({ email: "pending-429@test.com" }, "10.0.0.91"));
    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(2);
  });

  it("returns 200 silent (no email) for confirmed subscriber", async () => {
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "confirmed", token: "t" },
    };
    const res = await POST(makeRequest({ email: "confirmed-1@test.com" }, "10.0.0.2"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns 200 silent for unsubscribed subscriber", async () => {
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "unsubscribed", token: "t" },
    };
    const res = await POST(makeRequest({ email: "unsub-1@test.com" }, "10.0.0.3"));
    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns 200 silent for blocked subscriber", async () => {
    state.subscriberResponse = {
      data: { id: "x", name: null, status: "blocked", token: "t" },
    };
    const res = await POST(makeRequest({ email: "blocked-1@test.com" }, "10.0.0.4"));
    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns 200 silent for non-existent email", async () => {
    state.subscriberResponse = { data: null };
    const res = await POST(makeRequest({ email: "ghost-1@test.com" }, "10.0.0.5"));
    expect(res.status).toBe(200);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("returns 429 when IP rate limit hit", async () => {
    state.subscriberResponse = { data: null };
    const ip = "ratelimit-ip-" + Math.random();
    for (let i = 0; i < 3; i++) {
      const r = await POST(makeRequest({ email: `u${i}@test.com` }, ip));
      expect(r.status).toBe(200);
    }
    const r = await POST(makeRequest({ email: `u4@test.com` }, ip));
    expect(r.status).toBe(429);
  });

  it("returns 429 when email rate limit hit", async () => {
    state.subscriberResponse = { data: null };
    const email = `same-${Math.random()}@test.com`;
    const r1 = await POST(makeRequest({ email }, "11.0.0.1"));
    expect(r1.status).toBe(200);
    const r2 = await POST(makeRequest({ email }, "11.0.0.2"));
    expect(r2.status).toBe(429);
  });

  it("returns 400 on invalid email", async () => {
    const res = await POST(makeRequest({ email: "not-an-email" }, "10.0.0.6"));
    expect(res.status).toBe(400);
  });

  it("returns 403 when origin not allowed", async () => {
    const req = new Request("http://localhost:3000/api/events/resend-confirmation", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.7",
        origin: "https://attacker.example",
      },
      body: JSON.stringify({ email: "user@test.com" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 404 when feature flag is disabled", async () => {
    process.env.BLACKSHEEP_LIST_ENABLED = "false";
    vi.resetModules();
    const mod = await import("./route");
    const localPOST = mod.POST as unknown as typeof POST;
    const res = await localPOST(makeRequest({ email: "u@test.com" }, "10.0.0.8"));
    expect(res.status).toBe(404);
  });
});

// A resend is a fresh chance to confirm: if the sunset clock kept running from
// the original signup, someone pressing "Reinvia" on day 13 would be expired by
// the nightly cron and the new link would answer "invalid".
describe("POST /api/events/resend-confirmation — sunset window refresh", () => {
  const FIXED_NOW = "2026-10-07T10:00:00.000Z";
  const pendingRow = { id: "sub-42", name: "Mario", status: "pending", token: "t-pending" };

  beforeEach(() => {
    // Only Date is faked: promises and timers keep running for real.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(FIXED_NOW));
    state.subscriberResponse = { data: pendingRow };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("restarts only subscribed_at, and only after the email has gone out", async () => {
    const res = await POST(makeRequest({ email: "refresh-1@test.com" }, "12.0.0.1"));

    expect(res.status).toBe(200);
    expect(state.updates).toHaveLength(1);
    // Exactly one column: the follow-up counters are NOT part of a resend.
    expect(state.updates[0].payload).toEqual({ subscribed_at: FIXED_NOW });
    expect(state.callOrder).toEqual(["send", "update"]);
  });

  it("targets that one row and only while it is still pending", async () => {
    await POST(makeRequest({ email: "refresh-2@test.com" }, "12.0.0.2"));

    // A confirm landing between the lookup and the update must not be undone.
    expect(state.updates[0].filters).toEqual([
      ["id", "sub-42"],
      ["status", "pending"],
    ]);
  });

  it("changes nothing when the email could not be sent", async () => {
    state.sendResponse = { error: { name: "internal_server_error", message: "x" } };
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await POST(makeRequest({ email: "refresh-3@test.com" }, "12.0.0.3"));

    expect(res.status).toBe(500);
    expect(state.updates).toHaveLength(0);
  });

  it("still answers ok, and logs without the address, when the update fails", async () => {
    state.updateResponse = { error: { message: "connection reset" } };
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await POST(makeRequest({ email: "refresh-4@test.com" }, "12.0.0.4"));

    // The email is already on its way: the person must not be told it failed.
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorLog.mock.calls)).toContain("[RESEND_CONFIRM]");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("refresh-4@test.com");
  });

  // Characterization: these already pass, they pin that only a pending row ever
  // has its clock restarted (no email is sent for the others either).
  it.each(["confirmed", "unsubscribed", "blocked", "expired"])(
    "characterization: never touches a %s row",
    async (status) => {
      state.subscriberResponse = { data: { ...pendingRow, status } };

      await POST(makeRequest({ email: `refresh-${status}@test.com` }, `12.1.0.${Math.random()}`));

      expect(state.updates).toHaveLength(0);
    },
  );

  it("characterization: a missing row is never touched", async () => {
    state.subscriberResponse = { data: null };

    await POST(makeRequest({ email: "refresh-ghost@test.com" }, "12.2.0.1"));

    expect(state.updates).toHaveLength(0);
  });
});
