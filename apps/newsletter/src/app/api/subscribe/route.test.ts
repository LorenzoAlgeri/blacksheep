import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted state — shared across vi.mock() factories
// ---------------------------------------------------------------------------
const { state } = vi.hoisted(() => ({
  state: {
    /** Result of the initial subscribers lookup (null = new subscriber) */
    lookupResult: null as null | { id: string; token: string; status: string },
    /** Token returned by upsert */
    upsertToken: "upsert-token-abc",
    /** Simulated upsert DB error */
    upsertError: null as unknown,
    /** Simulated Resend send error */
    resendError: null as unknown,
    /** Track every table name passed to supabase.from() */
    fromCalls: [] as string[],
    /** One-shot Resend errors served before resendError */
    resendQueue: [] as unknown[],
    /** Track actual Resend send() calls */
    sendCalls: 0,
    /** Second argument of every emails.send call (where the idempotency key lives) */
    sendOptions: [] as unknown[],
    /** Every subscribers.update(): payload plus the .eq() filters chained on it */
    updates: [] as { payload: Record<string, unknown>; filters: [string, unknown][] }[],
    /** Every payload passed to subscribers.upsert() */
    upsertPayloads: [] as Record<string, unknown>[],
  },
}));

// ---------------------------------------------------------------------------
// Supabase mock
// We need to handle two distinct call patterns on "subscribers":
//  1. Lookup: .select().eq().single()   → state.lookupResult
//  2. Upsert: .upsert().select().single() → { token: upsertToken }
//  3. Timing-normalize: .select().eq().maybeSingle() → { data: null }
// And one on "site_config":
//  4. Config: .select().eq().single()   → { tagline, venue }
//  5. Timing-normalize: .select().eq().maybeSingle() → { data: null }
// ---------------------------------------------------------------------------
vi.mock("@/lib/supabase", () => {
  function maybeSingleResult() {
    return Promise.resolve({ data: null, error: null });
  }

  function makeBuilder(singleResolve: () => Promise<unknown>) {
    const b: Record<string, (...a: unknown[]) => unknown> = {};
    b.select = vi.fn(() => b);
    b.eq = vi.fn(() => b);
    b.single = vi.fn(singleResolve);
    b.maybeSingle = vi.fn(maybeSingleResult);
    b.update = vi.fn((payload: unknown) => {
      const call = {
        payload: payload as Record<string, unknown>,
        filters: [] as [string, unknown][],
      };
      state.updates.push(call);
      const chain = Object.assign(Promise.resolve({ error: null }), {
        eq: vi.fn((column: string, value: unknown) => {
          call.filters.push([column, value]);
          return chain;
        }),
      });
      return chain;
    });
    b.upsert = vi.fn((payload: unknown) => {
      state.upsertPayloads.push(payload as Record<string, unknown>);
      const inner: Record<string, (...a: unknown[]) => unknown> = {};
      inner.select = vi.fn(() => ({
        single: vi.fn(() =>
          Promise.resolve({
            data: state.upsertError ? null : { id: "sub-new", token: state.upsertToken },
            error: state.upsertError ?? null,
          }),
        ),
      }));
      return inner;
    });
    return b;
  }

  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        state.fromCalls.push(table);
        if (table === "site_config") {
          return makeBuilder(() =>
            Promise.resolve({
              data: { tagline: "EVERY MONDAY", venue: "11 Clubroom" },
              error: null,
            }),
          );
        }
        // "subscribers"
        return makeBuilder(() => Promise.resolve({ data: state.lookupResult, error: null }));
      }),
    }),
  };
});

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn((_args: unknown, options?: unknown) => {
        state.sendCalls++;
        state.sendOptions.push(options);
        const queued = state.resendQueue.shift();
        return Promise.resolve({ error: queued ?? state.resendError ?? null });
      }),
    },
  }),
}));

vi.mock("@/lib/rate-limit", () => ({ rateLimit: vi.fn(() => true) }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: vi.fn(() => "1.2.3.4"),
  getUserAgent: vi.fn(() => "test-agent"),
}));
vi.mock("@/lib/emails/confirmation", () => ({
  renderConfirmationEmail: vi.fn(() => "<html>confirm</html>"),
}));

// ---------------------------------------------------------------------------
// Module under test — re-imported fresh each test for state isolation
// ---------------------------------------------------------------------------
let POST: (req: Request) => Promise<Response>;

beforeEach(async () => {
  vi.resetModules();
  state.lookupResult = null;
  state.upsertPayloads = [];
  state.upsertToken = "upsert-token-abc";
  state.upsertError = null;
  state.resendError = null;
  state.fromCalls = [];
  state.sendCalls = 0;
  state.resendQueue = [];
  state.sendOptions = [];
  state.updates = [];
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

function makeReq(body: Record<string, unknown> = {}): Request {
  const defaultBody = { email: "test@example.com", gender: "female", ...body };
  return new Request("http://localhost:3000/api/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(defaultBody),
  });
}

// ---------------------------------------------------------------------------
// SEC-MED-05: timing oracle — response shape
// ---------------------------------------------------------------------------
describe("POST /api/subscribe — response shape [SEC-MED-05]", () => {
  it("returns { success: true } for a brand-new subscriber", async () => {
    state.lookupResult = null;
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ success: true });
  });

  it("returns { success: true } for a confirmed subscriber (same shape as new)", async () => {
    state.lookupResult = { id: "sub-1", token: "tok-1", status: "confirmed" };
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ success: true });
  });

  it("returns { success: true } for a pending subscriber (same shape as new)", async () => {
    state.lookupResult = { id: "sub-2", token: "tok-2", status: "pending" };
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ success: true });
  });

  it("returns { success: true } for a blocked subscriber (same shape as new)", async () => {
    state.lookupResult = { id: "sub-3", token: "tok-3", status: "blocked" };
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ success: true });
  });
});

// ---------------------------------------------------------------------------
// SEC-MED-05: timing normalization — confirmed/pending/blocked must run the
// same async DB work as the new-subscriber path before responding, so
// response time leakage cannot be used to enumerate subscriber status.
// We verify this by asserting that from("site_config") is queried even when
// the subscriber already exists (early-exit paths).
// ---------------------------------------------------------------------------
describe("POST /api/subscribe — timing normalization [SEC-MED-05]", () => {
  it("queries site_config even when subscriber is confirmed (prevents timing oracle)", async () => {
    state.lookupResult = { id: "sub-1", token: "tok-1", status: "confirmed" };
    await POST(makeReq());
    expect(state.fromCalls).toContain("site_config");
  });

  it("queries site_config even when subscriber is pending (prevents timing oracle)", async () => {
    state.lookupResult = { id: "sub-2", token: "tok-2", status: "pending" };
    await POST(makeReq());
    expect(state.fromCalls).toContain("site_config");
  });

  it("queries site_config even when subscriber is blocked (prevents timing oracle)", async () => {
    state.lookupResult = { id: "sub-3", token: "tok-3", status: "blocked" };
    await POST(makeReq());
    expect(state.fromCalls).toContain("site_config");
  });
});

// ---------------------------------------------------------------------------
// SEC-MED-05: functional correctness — email only to new and pending subs
// ---------------------------------------------------------------------------
describe("POST /api/subscribe — email send behaviour [SEC-MED-05]", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends a confirmation email for a new subscriber", async () => {
    state.lookupResult = null;
    await POST(makeReq());
    expect(state.sendCalls).toBe(1);
  });

  it("does NOT send email to a confirmed subscriber", async () => {
    state.lookupResult = { id: "sub-1", token: "tok-1", status: "confirmed" };
    await POST(makeReq());
    expect(state.sendCalls).toBe(0);
  });

  // A pending person who fills the form again is someone the first email never
  // reached. Answering "check your inbox" without sending anything left them
  // stuck for good, above all when that first send had failed.
  it("sends the confirmation again to a pending subscriber", async () => {
    state.lookupResult = { id: "sub-2", token: "tok-2", status: "pending" };
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    expect(state.sendCalls).toBe(1);
  });

  it("recovers when the first send failed and the person tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.lookupResult = null;
    state.resendQueue = [{ statusCode: 422, name: "validation_error" }];
    expect((await POST(makeReq())).status).toBe(500);

    state.lookupResult = { id: "sub-new", token: "upsert-token-abc", status: "pending" };
    expect((await POST(makeReq())).status).toBe(200);
    expect(state.sendCalls).toBe(2);
  });

  it("caps repeated requests for one address to an email every ten minutes (anti-bombing)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    state.lookupResult = { id: "sub-2", token: "tok-2", status: "pending" };

    vi.setSystemTime(new Date("2026-12-28T18:00:00.000Z"));
    await POST(makeReq());
    vi.setSystemTime(new Date("2026-12-28T18:09:00.000Z"));
    await POST(makeReq());
    vi.setSystemTime(new Date("2026-12-28T18:11:00.000Z"));
    await POST(makeReq());

    const [first, second, third] = state.sendOptions;
    expect(second).toEqual(first); // same key: Resend drops the duplicate
    expect(third).not.toEqual(first);
  });

  it("restarts the 14-day clock of a pending subscriber, and only that", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T18:00:00.000Z"));
    state.lookupResult = { id: "sub-2", token: "tok-2", status: "pending" };
    await POST(makeReq());
    expect(state.updates).toEqual([
      {
        payload: { subscribed_at: "2026-12-28T18:00:00.000Z" },
        filters: [
          ["id", "sub-2"],
          ["status", "pending"],
        ],
      },
    ]);
  });

  it("retries a rate-limited confirmation email", async () => {
    state.lookupResult = null;
    state.resendQueue = [{ statusCode: 429, name: "rate_limit_exceeded" }];
    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    expect(state.sendCalls).toBe(2);
  });

  it("does NOT send email to a blocked subscriber", async () => {
    state.lookupResult = { id: "sub-3", token: "tok-3", status: "blocked" };
    await POST(makeReq());
    expect(state.sendCalls).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Fase 0 — phone + instagram are optional here (decision D1)
// ---------------------------------------------------------------------------
describe("POST /api/subscribe — contact fields", () => {
  it("persists the normalized phone and instagram handle", async () => {
    state.lookupResult = null;
    await POST(makeReq({ phone: "333 123 4567", instagram: "@Lorenzo.Algerii" }));
    expect(state.upsertPayloads[0]).toMatchObject({
      phone: "+393331234567",
      instagram_handle: "lorenzo.algerii",
    });
  });

  it("leaves the contact columns untouched when the fields are absent", async () => {
    state.lookupResult = null;
    await POST(makeReq());
    // undefined (not null): an upsert must never wipe a number collected earlier
    expect(state.upsertPayloads[0].phone).toBeUndefined();
    expect(state.upsertPayloads[0].instagram_handle).toBeUndefined();
  });

  it("still subscribes when only the phone is given", async () => {
    state.lookupResult = null;
    const res = await POST(makeReq({ phone: "+39 333 123 4567" }));
    expect(res.status).toBe(200);
    expect(state.upsertPayloads[0].phone).toBe("+393331234567");
  });

  it("rejects an unparsable phone with 400", async () => {
    state.lookupResult = null;
    const res = await POST(makeReq({ phone: "chiamami" }));
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// A re-subscription is a NEW opt-in: it must restart the sunset / follow-up
// cycle, otherwise the cron expires the person (old subscribed_at) before they
// can confirm and the confirm link answers "invalid".
// ---------------------------------------------------------------------------
describe("POST /api/subscribe — opt-in cycle restart", () => {
  const FIXED_NOW = "2026-10-07T10:00:00.000Z";

  beforeEach(() => {
    // Only Date is faked: promises and timers keep running for real.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(FIXED_NOW));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["a brand-new subscriber", null],
    ["an unsubscribed subscriber", { id: "sub-u", token: "tok-u", status: "unsubscribed" }],
    ["an expired subscriber", { id: "sub-x", token: "tok-x", status: "expired" }],
  ])("restarts the cycle for %s", async (_label, lookup) => {
    state.lookupResult = lookup;
    await POST(makeReq());
    expect(state.upsertPayloads).toHaveLength(1);
    expect(state.upsertPayloads[0]).toMatchObject({
      status: "pending",
      subscribed_at: FIXED_NOW,
      follow_up_count: 0,
      follow_up_last_sent_at: null,
    });
  });

  // Characterization: these already pass, they guard the rows that must never be
  // rewritten by the public form.
  it.each([
    ["confirmed", { id: "sub-c", token: "tok-c", status: "confirmed" }],
    ["blocked", { id: "sub-b", token: "tok-b", status: "blocked" }],
    ["pending", { id: "sub-p", token: "tok-p", status: "pending" }],
  ])("characterization: never upserts a %s subscriber", async (_label, lookup) => {
    state.lookupResult = lookup;
    await POST(makeReq());
    expect(state.upsertPayloads).toHaveLength(0);
  });
});
