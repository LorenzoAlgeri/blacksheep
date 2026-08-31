import { describe, it, expect, vi, beforeEach } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    pendingResponse: { data: null as unknown, error: null as unknown },
    updateResponse: { error: null as unknown },
    updatePayloads: [] as Record<string, unknown>[],
    updatedIds: [] as string[][],
  },
}));

vi.mock("@/lib/supabase", () => {
  const updateBuilder = {
    in: vi.fn((_col: string, ids: string[]) => {
      state.updatedIds.push(ids);
      return Promise.resolve(state.updateResponse);
    }),
  };
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => Promise.resolve(state.pendingResponse)),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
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
  state.updateResponse = { error: null };
  state.updatePayloads = [];
  state.updatedIds = [];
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
