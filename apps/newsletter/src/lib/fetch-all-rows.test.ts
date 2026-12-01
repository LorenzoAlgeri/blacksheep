import { describe, it, expect, vi } from "vitest";
import { fetchAllRows, SUPABASE_MAX_ROWS } from "./fetch-all-rows";

type Row = { id: number };

/** Fake table of n rows served the way PostgREST serves ranges. */
function makeTable(n: number) {
  const rows: Row[] = Array.from({ length: n }, (_, i) => ({ id: i }));
  const calls: [number, number][] = [];
  const fetchPage = vi.fn(async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  });
  return { rows, calls, fetchPage };
}

describe("fetchAllRows", () => {
  it("returns every row of a table larger than one page", async () => {
    const { fetchPage } = makeTable(2182);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(2182);
  });

  it("keeps the rows in order across pages", async () => {
    const { fetchPage } = makeTable(2500);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.data[0].id).toBe(0);
    expect(result.data[999].id).toBe(999);
    expect(result.data[1000].id).toBe(1000);
    expect(result.data[2499].id).toBe(2499);
  });

  it("asks for pages of at most the Supabase row cap", async () => {
    const { calls, fetchPage } = makeTable(1500);
    await fetchAllRows<Row>(fetchPage);
    for (const [from, to] of calls) {
      expect(to - from + 1).toBeLessThanOrEqual(SUPABASE_MAX_ROWS);
    }
  });

  it("stops as soon as a page comes back short, without an extra empty call", async () => {
    const { fetchPage } = makeTable(1500);
    await fetchAllRows<Row>(fetchPage);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("makes a single call for a table that fits in one page", async () => {
    const { fetchPage } = makeTable(42);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(result.data).toHaveLength(42);
  });

  it("handles an exactly-full last page without looping forever", async () => {
    const { fetchPage } = makeTable(2000);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.data).toHaveLength(2000);
    expect(fetchPage).toHaveBeenCalledTimes(3); // 1000 + 1000 + empty probe
  });

  it("returns an empty list for an empty table", async () => {
    const { fetchPage } = makeTable(0);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
  });

  it("surfaces a database error instead of returning half the rows", async () => {
    const fetchPage = vi.fn(async (from: number) =>
      from === 0
        ? { data: Array.from({ length: 1000 }, (_, i) => ({ id: i })), error: null }
        : { data: null, error: { message: "boom" } },
    );
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.error?.message).toBe("boom");
    expect(result.data).toEqual([]);
  });

  it("refuses to load past the safety cap, and says so", async () => {
    const { fetchPage } = makeTable(50_000);
    const result = await fetchAllRows<Row>(fetchPage, { maxRows: 2000 });
    expect(result.data).toHaveLength(2000);
    expect(result.truncated).toBe(true);
  });

  it("does not flag truncation when everything fit", async () => {
    const { fetchPage } = makeTable(10);
    const result = await fetchAllRows<Row>(fetchPage);
    expect(result.truncated).toBe(false);
  });
});
