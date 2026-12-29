// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { verifyDoorToken } from "@/lib/door-token";

const SECRET = "test-signing-secret-at-least-32-chars-long";
const EVENT = "55555555-5555-4555-8555-555555555555";
const state = vi.hoisted(() => ({ session: null as unknown, event: null as unknown }));

vi.mock("@/lib/auth", () => ({ auth: async () => state.session }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => {
    const query = {
      from: () => query,
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: state.event, error: null }),
    };
    return query;
  },
}));

import { POST } from "./route";

const post = (body: unknown, id = EVENT) =>
  POST(
    new NextRequest(`https://x.test/api/admin/events/${id}/door-link`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-04T18:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("QR_SIGNING_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://newsletter.example.com/newsletter/");
  state.session = { user: { email: "admin@example.com" } };
  state.event = { id: EVENT, event_date: "2027-01-04T22:00:00Z", status: "published" };
});
afterEach(() => vi.useRealTimers());

describe("POST /api/admin/events/[id]/door-link", () => {
  it("is for admins only", async () => {
    state.session = null;
    expect((await post({ endTime: "05:00" })).status).toBe(401);
  });

  it("makes a link for this night that lasts 12 hours after it ends", async () => {
    const res = await post({ endTime: "05:00" });
    expect(res.status).toBe(201);
    const { url, expiresAt } = await res.json();
    expect(expiresAt).toBe("2027-01-05T16:00:00.000Z");
    // The code sits after "#": browsers never send that part to any server, so it
    // stays out of logs, link previews and referrers.
    const [base, token] = url.split("#");
    expect(base).toBe("https://newsletter.example.com/newsletter/porta");
    expect(verifyDoorToken(token, SECRET)).toEqual({
      valid: true,
      eventId: EVENT,
      expiresAt: new Date(expiresAt),
    });
  });

  it("builds the same address when the site URL has no /newsletter", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://newsletter.example.com");
    const { url } = await (await post({ endTime: "05:00" })).json();
    expect(url.split("#")[0]).toBe("https://newsletter.example.com/newsletter/porta");
  });

  it.each(["", "25:00", "5", "05:60", null])("refuses the closing time %s", async (endTime) => {
    expect((await post({ endTime })).status).toBe(400);
  });

  it("refuses an event that does not exist", async () => {
    state.event = null;
    expect((await post({ endTime: "05:00" })).status).toBe(404);
  });

  it("refuses an archived night: that link would be dead on arrival", async () => {
    state.event = { id: EVENT, event_date: "2027-01-04T22:00:00Z", status: "archived" };
    expect((await post({ endTime: "05:00" })).status).toBe(409);
  });

  it("refuses a night so old that the link would already be expired", async () => {
    vi.setSystemTime(new Date("2027-01-06T00:00:00Z"));
    expect((await post({ endTime: "05:00" })).status).toBe(409);
  });
});
