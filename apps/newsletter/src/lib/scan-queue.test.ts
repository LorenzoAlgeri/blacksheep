import { describe, it, expect } from "vitest";
import {
  enqueueScan,
  dropSyncedScans,
  summarizeQueue,
  type QueuedScan,
  type ScanVerdict,
} from "./scan-queue";

const scan = (token: string, scannedAt: string): QueuedScan => ({ token, scannedAt });

describe("enqueueScan", () => {
  it("appends a scan to an empty queue", () => {
    const queue = enqueueScan([], scan("BS1.a", "2026-09-15T00:10:00.000Z"));
    expect(queue).toHaveLength(1);
  });

  it("keeps the queue in scan order, because the first entry is the real one", () => {
    let queue = enqueueScan([], scan("BS1.a", "2026-09-15T00:10:00.000Z"));
    queue = enqueueScan(queue, scan("BS1.b", "2026-09-15T00:11:00.000Z"));
    expect(queue.map((s) => s.token)).toEqual(["BS1.a", "BS1.b"]);
  });

  it("ignores the same pass scanned twice in a row: one guest, one entry", () => {
    let queue = enqueueScan([], scan("BS1.a", "2026-09-15T00:10:00.000Z"));
    queue = enqueueScan(queue, scan("BS1.a", "2026-09-15T00:10:04.000Z"));
    expect(queue).toHaveLength(1);
  });

  it("caps the queue so a stuck sync cannot fill the phone's storage", () => {
    let queue: QueuedScan[] = [];
    for (let i = 0; i < 1200; i++) {
      queue = enqueueScan(queue, scan(`BS1.${i}`, "2026-09-15T00:10:00.000Z"));
    }
    expect(queue.length).toBeLessThanOrEqual(1000);
    // The newest scans are the ones that matter at the door
    expect(queue[queue.length - 1].token).toBe("BS1.1199");
  });
});

describe("dropSyncedScans", () => {
  const queue = [
    scan("BS1.a", "2026-09-15T00:10:00.000Z"),
    scan("BS1.b", "2026-09-15T00:11:00.000Z"),
    scan("BS1.c", "2026-09-15T00:12:00.000Z"),
  ];

  it("removes every scan the server answered for", () => {
    const verdicts: ScanVerdict[] = [
      { token: "BS1.a", status: "ok" },
      { token: "BS1.b", status: "already" },
    ];
    expect(dropSyncedScans(queue, verdicts).map((s) => s.token)).toEqual(["BS1.c"]);
  });

  it("removes rejected scans too: retrying a forged pass forever is pointless", () => {
    const verdicts: ScanVerdict[] = [{ token: "BS1.a", status: "invalid" }];
    expect(dropSyncedScans(queue, verdicts).map((s) => s.token)).toEqual(["BS1.b", "BS1.c"]);
  });

  it("keeps the queue untouched when the sync answered nothing", () => {
    expect(dropSyncedScans(queue, [])).toHaveLength(3);
  });
});

describe("summarizeQueue", () => {
  it("counts what the door still has to send", () => {
    const queue = [scan("BS1.a", "2026-09-15T00:10:00.000Z")];
    expect(summarizeQueue(queue)).toEqual({ pending: 1, oldest: "2026-09-15T00:10:00.000Z" });
  });

  it("says nothing is pending on an empty queue", () => {
    expect(summarizeQueue([])).toEqual({ pending: 0, oldest: null });
  });
});
