import { describe, it, expect, vi, beforeEach } from "vitest";

type UpdateAnswer = { data: { id: string }[] | null; error: unknown };

const { state } = vi.hoisted(() => ({
  state: {
    pendingResponse: { data: null as unknown, error: null as unknown },
    /**
     * Answer for the n-th update call (0-based). The default mimics a database
     * where every id of the chunk was still pending and got updated.
     */
    updateAnswer: null as ((ids: string[], callIndex: number) => UpdateAnswer) | null,
    updatePayloads: [] as Record<string, unknown>[],
    /** The id list of every update call, in order. */
    updatedIds: [] as string[][],
    /** The .eq() filters and the .select() columns chained on every update call. */
    updateChains: [] as { filters: [string, unknown][]; selected: string | null }[],
  },
}));

vi.mock("@/lib/supabase", () => {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => Promise.resolve(state.pendingResponse)),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
      const callIndex = state.updatePayloads.length - 1;
      const chain = { filters: [] as [string, unknown][], selected: null as string | null };
      state.updateChains.push(chain);
      let ids: string[] = [];
      const updateBuilder = {
        in: vi.fn((_col: string, list: string[]) => {
          ids = list;
          state.updatedIds.push(list);
          return updateBuilder;
        }),
        eq: vi.fn((column: string, value: unknown) => {
          chain.filters.push([column, value]);
          return updateBuilder;
        }),
        select: vi.fn((columns: string) => {
          chain.selected = columns;
          const answer = state.updateAnswer
            ? state.updateAnswer(ids, callIndex)
            : { data: ids.map((id) => ({ id })), error: null };
          return Promise.resolve(answer);
        }),
      };
      return updateBuilder;
    }),
  };
  return { getSupabase: () => ({ from: vi.fn(() => builder) }) };
});

let GET: (req: Request) => Promise<Response>;

const SECRET = "test-cron-secret";
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

function makeRequest(auth?: string): Request {
  return new Request("http://localhost:3000/api/cron/expire-pending", {
    headers: auth ? { authorization: auth } : {},
  });
}

beforeEach(async () => {
  vi.resetModules();
  process.env.CRON_SECRET = SECRET;
  state.pendingResponse = { data: [], error: null };
  state.updateAnswer = null;
  state.updatePayloads = [];
  state.updatedIds = [];
  state.updateChains = [];
  const mod = await import("./route");
  GET = mod.GET as unknown as typeof GET;
});

describe("GET /api/cron/expire-pending", () => {
  it("rejects a request without the cron secret", async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
  });

  it("rejects a wrong secret", async () => {
    const res = await GET(makeRequest("Bearer wrong-secret-value"));
    expect(res.status).toBe(401);
    expect(state.updatedIds).toHaveLength(0);
  });

  it("expires only the pending subscribers past the window", async () => {
    state.pendingResponse = {
      data: [
        { id: "old-1", status: "pending", created_at: daysAgo(30) },
        { id: "fresh-1", status: "pending", created_at: daysAgo(3) },
        { id: "old-2", status: "pending", created_at: daysAgo(15) },
      ],
      error: null,
    };

    const res = await GET(makeRequest(`Bearer ${SECRET}`));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.expired).toBe(2);
    expect(state.updatePayloads[0]).toEqual({ status: "expired" });
    expect(state.updatedIds[0].sort()).toEqual(["old-1", "old-2"]);
  });

  it("does nothing when every pending subscriber is still inside the window", async () => {
    state.pendingResponse = {
      data: [{ id: "fresh-1", status: "pending", created_at: daysAgo(1) }],
      error: null,
    };

    const res = await GET(makeRequest(`Bearer ${SECRET}`));
    const json = await res.json();

    expect(json.expired).toBe(0);
    expect(state.updatedIds).toHaveLength(0);
  });

  it("reports a database failure instead of claiming success", async () => {
    state.pendingResponse = { data: null, error: { message: "boom" } };

    const res = await GET(makeRequest(`Bearer ${SECRET}`));

    expect(res.status).toBe(500);
  });
});

// The first production run finds ~290 rows to expire. A single `in("id", [...])`
// puts every id in the URL (~37 chars each, ~10 KB), which PostgREST may refuse:
// the cron would answer 500 every night. The update goes out in blocks, and each
// block re-checks the status so a person who confirms mid-run is left alone.
describe("GET /api/cron/expire-pending — chunked, guarded update", () => {
  const manyPending = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `old-${i}`,
      status: "pending",
      created_at: daysAgo(30),
    }));

  it.each([
    [1, [1]],
    [100, [100]],
    [101, [100, 1]],
    // Tomorrow's first real run: 288 pending past the window.
    [288, [100, 100, 88]],
    [1000, Array.from({ length: 10 }, () => 100)],
  ])("splits %i ids into blocks of at most 100", async (total, expected) => {
    // 100 ids is ~3.7 KB of URL, well under the ~8 KB a gateway accepts; 200 left
    // about 500 characters of margin.
    state.pendingResponse = { data: manyPending(total), error: null };

    await GET(makeRequest(`Bearer ${SECRET}`));

    expect(state.updatedIds.map((ids) => ids.length)).toEqual(expected);
  });

  it("updates in blocks of at most 100 ids, each id exactly once", async () => {
    state.pendingResponse = { data: manyPending(450), error: null };

    const res = await GET(makeRequest(`Bearer ${SECRET}`));
    const json = await res.json();

    expect(state.updatedIds.map((ids) => ids.length)).toEqual([100, 100, 100, 100, 50]);
    const all = state.updatedIds.flat();
    expect(new Set(all).size).toBe(450);
    expect(json.expired).toBe(450);
    expect(json.scanned).toBe(450);
  });

  it("guards every block on status = pending and asks for the updated ids back", async () => {
    state.pendingResponse = { data: manyPending(250), error: null };

    await GET(makeRequest(`Bearer ${SECRET}`));

    expect(state.updateChains).toHaveLength(3);
    for (const chain of state.updateChains) {
      expect(chain.filters).toEqual([["status", "pending"]]);
      expect(chain.selected).toBe("id");
    }
    expect(state.updatePayloads).toEqual([
      { status: "expired" },
      { status: "expired" },
      { status: "expired" },
    ]);
  });

  it("counts only the rows really updated, not the ones it asked for", async () => {
    state.pendingResponse = { data: manyPending(3), error: null };
    // One of the three confirmed between the select and the update: the status
    // guard filters it out, so the database hands back two ids.
    state.updateAnswer = (ids) => ({ data: ids.slice(0, 2).map((id) => ({ id })), error: null });

    const res = await GET(makeRequest(`Bearer ${SECRET}`));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.expired).toBe(2);
    expect(json.scanned).toBe(3);
  });

  it("sums the rows updated across all blocks", async () => {
    state.pendingResponse = { data: manyPending(450), error: null };
    // Each block loses 10 rows to a concurrent confirm.
    state.updateAnswer = (ids) => ({ data: ids.slice(10).map((id) => ({ id })), error: null });

    const res = await GET(makeRequest(`Bearer ${SECRET}`));

    expect((await res.json()).expired).toBe(450 - 5 * 10);
  });

  it("stops at the first failing block: 500 DB_ERROR, later blocks never sent", async () => {
    state.pendingResponse = { data: manyPending(450), error: null };
    state.updateAnswer = (ids, callIndex) =>
      callIndex === 1
        ? { data: null, error: { message: "URI too long" } }
        : { data: ids.map((id) => ({ id })), error: null };
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await GET(makeRequest(`Bearer ${SECRET}`));
    const json = await res.json();

    expect(res.status).toBe(500);
    expect(json.code).toBe("DB_ERROR");
    // Block 0 is already committed (idempotent job: the next run picks up the
    // rest), block 2 is never attempted.
    expect(state.updatedIds).toHaveLength(2);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(String(errorLog.mock.calls[0])).toContain("URI too long");
    // Nothing identifying a person (or even a row) goes in the log.
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("old-");
    errorLog.mockRestore();
  });

  it("answers 500 when the very first block fails", async () => {
    state.pendingResponse = { data: manyPending(2), error: null };
    state.updateAnswer = () => ({ data: null, error: { message: "boom" } });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await GET(makeRequest(`Bearer ${SECRET}`));

    expect(res.status).toBe(500);
    expect(state.updatedIds).toHaveLength(1);
    errorLog.mockRestore();
  });
});
