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
    subscriberResponse: { data: null as unknown, error: null as unknown },
    updateResponse: { error: null as unknown },
    updatePayloads: [] as Record<string, unknown>[],
  },
}));

vi.mock("@/lib/supabase", () => {
  const updateBuilder = { eq: vi.fn(() => Promise.resolve(state.updateResponse)) };
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    maybeSingle: vi.fn(() => Promise.resolve(state.subscriberResponse)),
    update: vi.fn((payload: unknown) => {
      state.updatePayloads.push(payload as Record<string, unknown>);
      return updateBuilder;
    }),
  };
  return { getSupabase: () => ({ from: vi.fn(() => builder) }) };
});

let POST: (req: Request) => Promise<Response>;

const TOKEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function makeRequest(body: object, ip = "127.0.0.1"): Request {
  return new Request("http://localhost:3000/api/subscribers/contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
      origin: "http://localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  vi.resetModules();
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  vi.stubEnv("NODE_ENV", "test");
  state.subscriberResponse = { data: { id: "sub-1", status: "confirmed" }, error: null };
  state.updateResponse = { error: null };
  state.updatePayloads = [];
  const mod = await import("./route");
  POST = mod.POST as unknown as typeof POST;
});

describe("POST /api/subscribers/contact", () => {
  it("saves a normalized phone for a confirmed subscriber", async () => {
    const res = await POST(makeRequest({ token: TOKEN, phone: "333 123 4567" }, "5.5.5.1"));

    expect(res.status).toBe(200);
    expect(state.updatePayloads[0]).toMatchObject({ phone: "+393331234567" });
  });

  it("saves a normalized instagram handle", async () => {
    await POST(makeRequest({ token: TOKEN, instagram: "@Mario.Rossi" }, "5.5.5.2"));
    expect(state.updatePayloads[0]).toMatchObject({ instagram_handle: "mario.rossi" });
  });

  it("overwrites what is on file: the person is correcting their own data", async () => {
    state.subscriberResponse = {
      data: { id: "sub-1", status: "confirmed", phone: "+393339999999" },
      error: null,
    };
    await POST(makeRequest({ token: TOKEN, phone: "3331234567" }, "5.5.5.3"));
    expect(state.updatePayloads[0]).toMatchObject({ phone: "+393331234567" });
  });

  it("rejects an unparsable phone", async () => {
    const res = await POST(makeRequest({ token: TOKEN, phone: "chiamami" }, "5.5.5.4"));
    expect(res.status).toBe(400);
    expect(state.updatePayloads).toHaveLength(0);
  });

  it("does nothing when both fields are empty", async () => {
    const res = await POST(makeRequest({ token: TOKEN, phone: "", instagram: "" }, "5.5.5.5"));
    expect(res.status).toBe(400);
    expect(state.updatePayloads).toHaveLength(0);
  });

  it("refuses an unknown token", async () => {
    state.subscriberResponse = { data: null, error: null };
    const res = await POST(makeRequest({ token: TOKEN, phone: "3331234567" }, "5.5.5.6"));
    expect(res.status).toBe(404);
  });

  it("refuses a subscriber who has not confirmed yet", async () => {
    state.subscriberResponse = { data: { id: "sub-1", status: "pending" }, error: null };
    const res = await POST(makeRequest({ token: TOKEN, phone: "3331234567" }, "5.5.5.7"));
    expect(res.status).toBe(404);
  });

  it("rejects a malformed token without hitting the database", async () => {
    const res = await POST(makeRequest({ token: "nope", phone: "3331234567" }, "5.5.5.8"));
    expect(res.status).toBe(400);
    expect(state.updatePayloads).toHaveLength(0);
  });

  it("silently accepts a honeypot submission without writing anything", async () => {
    const res = await POST(
      makeRequest({ token: TOKEN, phone: "3331234567", website: "bot" }, "5.5.5.9"),
    );
    expect(res.status).toBe(200);
    expect(state.updatePayloads).toHaveLength(0);
  });

  it("rate limits a flood from one address", async () => {
    const ip = "5.5.5.99";
    let last: Response | undefined;
    for (let i = 0; i < 12; i++) {
      last = await POST(makeRequest({ token: TOKEN, phone: "3331234567" }, ip));
    }
    expect(last?.status).toBe(429);
  });
});
