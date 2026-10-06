import { describe, it, expect, vi, beforeEach } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    /** Scheduled newsletters the fake database reports as due. */
    dueNewsletters: [] as unknown[],
    /** How many confirmed subscribers the fake database holds. */
    confirmedCount: 0,
    /** Every [from, to] range the route asked the subscribers table for. */
    ranges: [] as [number, number][],
    /** Every .order() the route applied to the subscribers query. */
    orders: [] as { column: string; options: unknown }[],
    /** Every [column, value] the route passed to .eq() on the subscribers query. */
    filters: [] as [string, unknown][],
    /** Every column list the route passed to .select() on the subscribers query. */
    selects: [] as unknown[],
    /** 1-based number of the subscribers page that fails; 0 = never. */
    failOnPage: 0,
    campaignInserts: [] as Record<string, unknown>[],
    recipientsInsert: [] as unknown[],
    sendCalls: [] as Record<string, unknown>[],
  },
}));

vi.mock("@/lib/supabase", () => {
  /** PostgREST hands back at most 1000 rows, and silently caps a range wider than that. */
  const SUPABASE_CAP = 1000;

  const row = (i: number) => ({ token: `token-${i}` });

  function scheduledBuilder() {
    const builder: Record<string, unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.update = () => builder;
    // End of the "due newsletters" read.
    builder.lte = () => Promise.resolve({ data: state.dueNewsletters, error: null });
    // End of the atomic claim (update ... select("id").single()).
    builder.single = () => Promise.resolve({ data: { id: "nl-1" }, error: null });
    return builder;
  }

  function subscribersBuilder() {
    const builder: Record<string, unknown> = {};
    builder.select = (columns: unknown) => {
      state.selects.push(columns);
      return builder;
    };
    builder.eq = (column: string, value: unknown) => {
      state.filters.push([column, value]);
      return builder;
    };
    builder.order = (column: string, options: unknown) => {
      state.orders.push({ column, options });
      return builder;
    };
    builder.range = (from: number, to: number) => {
      state.ranges.push([from, to]);
      if (state.failOnPage === state.ranges.length) {
        return Promise.resolve({ data: null, error: { message: "boom" } });
      }
      const size = Math.min(to - from + 1, SUPABASE_CAP);
      const end = Math.min(from + size, state.confirmedCount);
      const rows = [];
      for (let i = from; i < end; i++) rows.push(row(i));
      return Promise.resolve({ data: rows, error: null });
    };
    // A query without .range() is what caused the bug: capped, silently.
    builder.then = (resolve: (value: unknown) => unknown) => {
      const rows = [];
      for (let i = 0; i < Math.min(state.confirmedCount, SUPABASE_CAP); i++) rows.push(row(i));
      return Promise.resolve({ data: rows, error: null }).then(resolve);
    };
    return builder;
  }

  const campaignsBuilder = {
    insert: (payload: Record<string, unknown>) => {
      state.campaignInserts.push(payload);
      return campaignsBuilder;
    },
    select: () => campaignsBuilder,
    single: () => Promise.resolve({ data: { id: "camp-1" }, error: null }),
    update: () => ({ eq: () => ({ is: () => Promise.resolve({ error: null }) }) }),
    // Phase 2 (drain of stuck campaigns): nothing waiting.
    not: () => campaignsBuilder,
    order: () => Promise.resolve({ data: [], error: null }),
  };

  const recipientsBuilder = {
    insert: (rows: unknown) => {
      state.recipientsInsert.push(rows);
      return Promise.resolve({ error: null });
    },
  };

  return {
    getSupabase: () => ({
      from: (table: string) => {
        if (table === "scheduled_newsletters") return scheduledBuilder();
        if (table === "subscribers") return subscribersBuilder();
        if (table === "newsletter_campaigns") return campaignsBuilder;
        if (table === "newsletter_campaign_recipients") return recipientsBuilder;
        throw new Error(`Unexpected table in cron send-scheduled test: ${table}`);
      },
    }),
  };
});

vi.mock("@/lib/send-batch", () => ({
  runCampaignSend: vi.fn((params: Record<string, unknown>) => {
    state.sendCalls.push(params);
    return Promise.resolve({
      campaignId: params.campaignId,
      status: "complete",
      delivered: state.confirmedCount,
      totalDelivered: state.confirmedCount,
      totalRecipients: state.confirmedCount,
      retryable: 0,
      failed: 0,
      orphaned: 0,
    });
  }),
}));

let GET: (req: Request) => Promise<Response>;

const SECRET = "test-cron-secret";

function makeRequest(auth?: string): Request {
  return new Request("http://localhost:3000/api/cron/send-scheduled", {
    headers: auth ? { authorization: auth } : {},
  });
}

const authorized = () => makeRequest(`Bearer ${SECRET}`);

beforeEach(async () => {
  vi.resetModules();
  process.env.CRON_SECRET = SECRET;
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  state.dueNewsletters = [
    {
      id: "nl-1",
      subject: "Stasera si entra",
      html: "<p>ciao</p>",
      scheduled_at: "2026-10-05T08:00:00.000Z",
      sent: false,
    },
  ];
  state.confirmedCount = 0;
  state.ranges = [];
  state.orders = [];
  state.filters = [];
  state.selects = [];
  state.failOnPage = 0;
  state.campaignInserts = [];
  state.recipientsInsert = [];
  state.sendCalls = [];
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
});

describe("GET /api/cron/send-scheduled", () => {
  it("rejects a request without the cron secret", async () => {
    state.confirmedCount = 5;
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(state.campaignInserts).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("rejects a wrong secret", async () => {
    state.confirmedCount = 5;
    const res = await GET(makeRequest("Bearer wrong-secret-value"));
    expect(res.status).toBe(401);
    expect(state.campaignInserts).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
  });
});

describe("GET /api/cron/send-scheduled — the whole list, not the first page", () => {
  it("reaches every confirmed subscriber past the 1000-row cap", async () => {
    state.confirmedCount = 1182; // 1000 on the first page + 182 on the second

    const res = await GET(authorized());

    expect(res.status).toBe(200);
    expect(state.campaignInserts).toHaveLength(1);
    expect(state.campaignInserts[0].recipient_count).toBe(1182);
    expect((state.recipientsInsert.flat() as unknown[]).length).toBe(1182);
  });

  it("records each subscriber token once, in the recipients of that campaign", async () => {
    state.confirmedCount = 1182;

    await GET(authorized());

    const recipients = state.recipientsInsert.flat() as {
      campaign_id: string;
      subscriber_token: string;
    }[];
    expect(new Set(recipients.map((r) => r.subscriber_token)).size).toBe(1182);
    expect(recipients.every((r) => r.campaign_id === "camp-1")).toBe(true);
  });

  it("asks for a second page when the first is exactly full, then stops", async () => {
    state.confirmedCount = 1000; // the page boundary: the route cannot know it is the end

    await GET(authorized());

    expect(state.ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(state.campaignInserts[0].recipient_count).toBe(1000);
    expect((state.recipientsInsert.flat() as unknown[]).length).toBe(1000);
  });

  it("still works for a list that fits in a single page", async () => {
    state.confirmedCount = 120;

    await GET(authorized());

    expect(state.campaignInserts[0].recipient_count).toBe(120);
    expect(state.ranges).toEqual([[0, 999]]);
  });

  it("reads only confirmed subscribers, never pending, unsubscribed or blocked ones", async () => {
    state.confirmedCount = 1182;

    await GET(authorized());

    // Every page goes through the same filter, so it is applied once per page.
    expect(state.filters).toEqual([
      ["status", "confirmed"],
      ["status", "confirmed"],
    ]);
  });

  it("selects only the token column of each subscriber", async () => {
    state.confirmedCount = 120;

    await GET(authorized());

    expect(state.selects).toEqual(["token"]);
  });

  it("orders the subscribers by id so pages cannot repeat or skip rows", async () => {
    state.confirmedCount = 1182;

    await GET(authorized());

    expect(state.orders).toContainEqual({ column: "id", options: { ascending: true } });
  });

  it("creates no campaign and sends nothing when a later page fails to load", async () => {
    state.confirmedCount = 1182;
    state.failOnPage = 2;

    const res = await GET(authorized());

    expect(res.status).toBe(200);
    expect(state.campaignInserts).toHaveLength(0);
    expect(state.recipientsInsert).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
  });

  it("skips the newsletter when nobody is confirmed", async () => {
    state.confirmedCount = 0;

    const res = await GET(authorized());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(state.campaignInserts).toHaveLength(0);
    expect(state.sendCalls).toHaveLength(0);
    expect(json.scheduled).toEqual([]);
  });

  it("hands the created campaign to the sender", async () => {
    state.confirmedCount = 1182;

    await GET(authorized());

    expect(state.sendCalls).toHaveLength(1);
    expect(state.sendCalls[0]).toMatchObject({
      campaignId: "camp-1",
      subject: "Stasera si entra",
      html: "<p>ciao</p>",
    });
  });
});
