import { describe, it, expect, vi, beforeEach } from "vitest";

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
    /** How many confirmed subscribers the fake database holds. */
    confirmedCount: 0,
    /** Every [from, to] range the route asked the subscribers table for. */
    ranges: [] as [number, number][],
    campaignResponse: { data: null as unknown, error: null as unknown },
    recipientsInsert: [] as unknown[],
    sendCalls: 0,
  },
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn(() => Promise.resolve(state.session)) }));

vi.mock("@/lib/supabase", () => {
  /** PostgREST hands back at most 1000 rows, and silently caps a range wider than that. */
  const SUPABASE_CAP = 1000;

  function subscribersBuilder() {
    const builder: Record<string, unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.ilike = () => builder;
    builder.maybeSingle = () => Promise.resolve({ data: null, error: null });
    builder.range = (from: number, to: number) => {
      state.ranges.push([from, to]);
      const size = Math.min(to - from + 1, SUPABASE_CAP);
      const end = Math.min(from + size, state.confirmedCount);
      const rows = [];
      for (let i = from; i < end; i++) {
        rows.push({ email: `sub${i}@test.com`, token: `token-${i}` });
      }
      return Promise.resolve({ data: rows, error: null });
    };
    // A query without .range() is what caused the bug: capped, silently.
    builder.then = (resolve: (value: unknown) => unknown) => {
      const rows = [];
      for (let i = 0; i < Math.min(state.confirmedCount, SUPABASE_CAP); i++) {
        rows.push({ email: `sub${i}@test.com`, token: `token-${i}` });
      }
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    };
    return builder;
  }

  const campaignsBuilder = {
    insert: vi.fn(() => campaignsBuilder),
    select: vi.fn(() => campaignsBuilder),
    single: vi.fn(() => Promise.resolve(state.campaignResponse)),
    update: vi.fn(() => ({
      eq: vi.fn(() => ({ is: vi.fn(() => Promise.resolve({ error: null })) })),
    })),
  };

  const recipientsBuilder = {
    insert: vi.fn((rows: unknown) => {
      state.recipientsInsert.push(rows);
      return Promise.resolve({ error: null });
    }),
    select: vi.fn(() => recipientsBuilder),
    eq: vi.fn(() => recipientsBuilder),
    is: vi.fn(() => recipientsBuilder),
    limit: vi.fn(() => Promise.resolve({ data: [], error: null })),
  };

  const siteConfigBuilder = {
    select: vi.fn(() => siteConfigBuilder),
    eq: vi.fn(() => siteConfigBuilder),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
  };

  return {
    getSupabase: () => ({
      from: vi.fn((table: string) => {
        if (table === "subscribers") return subscribersBuilder();
        if (table === "newsletter_campaigns") return campaignsBuilder;
        if (table === "newsletter_campaign_recipients") return recipientsBuilder;
        return siteConfigBuilder;
      }),
    }),
  };
});

vi.mock("@/lib/resend", () => ({
  getResend: () => ({
    emails: {
      send: vi.fn(() => {
        state.sendCalls += 1;
        return Promise.resolve({ error: null });
      }),
    },
  }),
}));

vi.mock("@/lib/send-batch", () => ({
  runCampaignSend: vi.fn(({ campaignId }: { campaignId: string }) =>
    Promise.resolve({
      campaignId,
      status: "complete",
      delivered: state.confirmedCount,
      totalDelivered: state.confirmedCount,
      totalRecipients: state.confirmedCount,
      retryable: 0,
      failed: 0,
      orphaned: 0,
    }),
  ),
}));

let POST: (req: Request) => Promise<Response>;

function makeRequest(body: object): Request {
  return new Request("http://localhost:3000/api/admin/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validBody = { subject: "Ci sei dentro", html: "<p>ciao</p>", deliveryMode: "all" };

beforeEach(async () => {
  vi.resetModules();
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  process.env.RESEND_FROM_EMAIL = "BLACK SHEEP <noreply@test.com>";
  state.session = { user: { email: "admin@test.com" } };
  state.confirmedCount = 0;
  state.ranges = [];
  state.campaignResponse = { data: { id: "camp-1" }, error: null };
  state.recipientsInsert = [];
  state.sendCalls = 0;
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

describe("POST /api/admin/send — the whole list, not the first page", () => {
  it("refuses an unauthenticated request", async () => {
    state.session = null;
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(401);
  });

  it("records every confirmed subscriber as a recipient, past the 1000-row cap", async () => {
    state.confirmedCount = 2182;

    const res = await POST(makeRequest(validBody));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.total).toBe(2182);
  });

  it("reads the subscribers in pages instead of one uncapped query", async () => {
    state.confirmedCount = 2182;
    await POST(makeRequest(validBody));
    expect(state.ranges.length).toBeGreaterThanOrEqual(3);
  });

  it("creates one recipient row per subscriber", async () => {
    state.confirmedCount = 2182;
    await POST(makeRequest(validBody));
    const inserted = state.recipientsInsert.flat() as unknown[];
    expect(inserted).toHaveLength(2182);
  });

  it("still works for a list that fits in a single page", async () => {
    state.confirmedCount = 120;
    const res = await POST(makeRequest(validBody));
    const json = await res.json();
    expect(json.total).toBe(120);
  });

  it("refuses to send when there is nobody confirmed", async () => {
    state.confirmedCount = 0;
    const res = await POST(makeRequest(validBody));
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.code).toBe("NO_SUBSCRIBERS");
  });
});
