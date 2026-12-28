import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchJoinableEvents } from "./fetchJoinableEvents";

const { state } = vi.hoisted(() => ({
  state: {
    events: { data: [] as unknown[] | null, error: null as unknown },
    counts: {} as Record<string, { count: number | null; error: unknown }>,
  },
}));

vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    from: (table: string) => {
      if (table === "list_events") {
        const builder = {
          select: () => builder,
          eq: () => builder,
          gte: () => builder,
          order: () => builder,
          limit: () => Promise.resolve(state.events),
        };
        return builder;
      }
      return {
        select: () => ({
          eq: (_column: string, id: string) =>
            Promise.resolve(state.counts[id] ?? { count: 0, error: null }),
        }),
      };
    },
  }),
}));

const event = {
  id: "e1",
  slug: "closing-party",
  title: "Closing Party",
  event_date: "2099-12-28T22:00:00.000Z",
  registration_deadline: null as string | null,
  capacity: null as number | null,
};

beforeEach(() => {
  vi.stubEnv("BLACKSHEEP_LIST_ENABLED", "true");
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.events = { data: [event], error: null };
  state.counts = {};
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("fetchJoinableEvents", () => {
  it("returns slug, title and date of the open events", async () => {
    expect(await fetchJoinableEvents()).toEqual([
      { slug: "closing-party", title: "Closing Party", event_date: event.event_date },
    ]);
  });

  it("leaves out an event whose list is closed", async () => {
    state.events.data = [{ ...event, registration_deadline: "2020-01-01T00:00:00.000Z" }];
    expect(await fetchJoinableEvents()).toEqual([]);
  });

  it("leaves out a full event and keeps one with room", async () => {
    state.events.data = [
      { ...event, id: "full", slug: "full", capacity: 10 },
      { ...event, id: "room", slug: "room", capacity: 10 },
    ];
    state.counts = { full: { count: 10, error: null }, room: { count: 9, error: null } };
    expect((await fetchJoinableEvents()).map((e) => e.slug)).toEqual(["room"]);
  });

  it("leaves out an event whose count cannot be read", async () => {
    state.events.data = [{ ...event, capacity: 10 }];
    state.counts = { e1: { count: null, error: { message: "down" } } };
    expect(await fetchJoinableEvents()).toEqual([]);
  });

  it("returns nothing when the list feature is off or the query fails", async () => {
    state.events = { data: null, error: { message: "down" } };
    expect(await fetchJoinableEvents()).toEqual([]);
    state.events = { data: [event], error: null };
    vi.stubEnv("BLACKSHEEP_LIST_ENABLED", "false");
    expect(await fetchJoinableEvents()).toEqual([]);
  });
});
