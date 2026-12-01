import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { subscriberBadge } from "./badge-status";
import { matchesQuery } from "./subscriber-search";
import { romeDateKey, pickTonightEvent, countInside } from "./tonight";
import { downloadExport, filenameFromDisposition } from "./download-export";
import { jobStore } from "../job-store";

describe("subscriberBadge (B6 guard)", () => {
  it("maps the known subscriber states to the shared badge", () => {
    expect(subscriberBadge("confirmed")).toEqual({ status: "confirmed" });
    expect(subscriberBadge("pending")).toEqual({ status: "pending" });
    expect(subscriberBadge("blocked")).toEqual({ status: "blocked" });
    expect(subscriberBadge("expired")).toEqual({ status: "expired" });
  });

  it("gives unsubscribed a readable label instead of crashing", () => {
    expect(subscriberBadge("unsubscribed")).toEqual({ status: "archived", label: "Disiscritto" });
  });

  it("returns null for unknown or empty states", () => {
    expect(subscriberBadge("weird")).toBeNull();
    expect(subscriberBadge(null)).toBeNull();
  });
});

describe("matchesQuery (B16)", () => {
  const row = {
    email: "Luca.Rossi@Example.com",
    name: "Luca Rossi",
    phone: "+39 333 123 4567",
    instagram: "@luca.night",
  };

  it("matches email and name case-insensitively", () => {
    expect(matchesQuery(row, "luca.rossi@")).toBe(true);
    expect(matchesQuery(row, "ROSSI")).toBe(true);
  });

  it("matches phone digits ignoring spaces and prefix", () => {
    expect(matchesQuery(row, "3331234")).toBe(true);
    expect(matchesQuery(row, "333 123")).toBe(true);
  });

  it("matches instagram with or without the @", () => {
    expect(matchesQuery(row, "@luca.night")).toBe(true);
    expect(matchesQuery(row, "luca.night")).toBe(true);
  });

  it("an empty query matches everything, a miss matches nothing", () => {
    expect(matchesQuery(row, "   ")).toBe(true);
    expect(matchesQuery(row, "marco")).toBe(false);
  });

  it("tolerates missing fields", () => {
    expect(matchesQuery({ email: "a@b.it", name: null }, "a@b")).toBe(true);
    expect(matchesQuery({ email: null, name: null }, "x")).toBe(false);
  });
});

describe("tonight (F11)", () => {
  it("computes the calendar day in Rome, not in UTC", () => {
    // 23:30 UTC on 30 Nov is already 1 Dec in Rome (UTC+1 in winter).
    expect(romeDateKey(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(romeDateKey(new Date("2026-11-30T21:00:00Z"))).toBe("2026-11-30");
  });

  it("picks the published event whose date is today in Rome", () => {
    const now = new Date("2026-11-30T18:00:00Z");
    const events = [
      { id: "future", event_date: "2026-12-07T22:00:00Z", status: "published" },
      { id: "tonight", event_date: "2026-11-30T22:00:00Z", status: "published" },
      { id: "past", event_date: "2026-11-23T22:00:00Z", status: "published" },
    ];
    expect(pickTonightEvent(events, now)?.id).toBe("tonight");
  });

  it("ignores drafts and returns null when nothing is on tonight", () => {
    const now = new Date("2026-11-30T18:00:00Z");
    expect(
      pickTonightEvent([{ id: "d", event_date: "2026-11-30T22:00:00Z", status: "draft" }], now),
    ).toBeNull();
    expect(pickTonightEvent([], now)).toBeNull();
  });

  it("counts only the guests who are inside", () => {
    expect(
      countInside([
        { attendedAt: "2026-11-30T22:10:00Z" },
        { attendedAt: null },
        { attendedAt: "2026-11-30T22:40:00Z" },
      ]),
    ).toBe(2);
  });
});

describe("downloadExport (B1 + F9)", () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    jobStore.reset();
    URL.createObjectURL = vi.fn(() => "blob:fake");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  it("reads the filename from Content-Disposition", () => {
    expect(filenameFromDisposition('attachment; filename="lista.xlsx"', "x.xlsx")).toBe(
      "lista.xlsx",
    );
    expect(filenameFromDisposition(null, "x.xlsx")).toBe("x.xlsx");
  });

  it("registers a running job, then finishes it as done", async () => {
    const states: string[] = [];
    const unsubscribe = jobStore.subscribe(() => {
      const job = jobStore.getSnapshot().find((j) => j.id === "export-1");
      if (job) states.push(job.status);
    });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      headers: new Headers({ "Content-Disposition": 'attachment; filename="a.xlsx"' }),
      blob: async () => new Blob(["x"]),
    })) as unknown as typeof fetch;

    const result = await downloadExport({
      href: "/api/x.xlsx",
      jobId: "export-1",
      label: "Export Excel",
      fallbackName: "export.xlsx",
      fetchImpl,
    });
    unsubscribe();

    expect(result).toEqual({ ok: true, filename: "a.xlsx" });
    expect(states[0]).toBe("running");
    expect(states[states.length - 1]).toBe("done");
  });

  it("finishes the job as error when the server says no", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: new Headers(),
      blob: async () => new Blob([]),
    })) as unknown as typeof fetch;

    const result = await downloadExport({
      href: "/api/x.xlsx",
      jobId: "export-2",
      label: "Export Excel",
      fallbackName: "export.xlsx",
      fetchImpl,
    });

    expect(result.ok).toBe(false);
    expect(jobStore.getSnapshot().find((j) => j.id === "export-2")?.status).toBe("error");
  });
});
