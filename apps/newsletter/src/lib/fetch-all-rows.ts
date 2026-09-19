/**
 * Read every row of a query, not just the first page.
 *
 * Supabase caps REST responses at 1000 rows. A query without `.range()` looks
 * like it returned everything and quietly hands back the first thousand — which
 * is how a newsletter to 2182 confirmed subscribers reached 1000 of them and
 * nobody noticed: the other 1182 were never even recorded as recipients.
 *
 * Use this wherever "all the rows" is the actual requirement: recipients of a
 * campaign, the guest list downloaded at the door, a full export. For anything
 * shown in a paginated screen, keep using `.range()` directly.
 */

/** PostgREST's default row cap on Supabase. */
export const SUPABASE_MAX_ROWS = 1000;

/** Nothing in this product legitimately needs more; past this, something is wrong. */
const DEFAULT_MAX_ROWS = 50_000;

export type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

export type FetchAllResult<T> = {
  data: T[];
  error: { message: string } | null;
  /** True when the safety cap stopped the read before the table ended. */
  truncated: boolean;
};

export async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  options: { pageSize?: number; maxRows?: number } = {},
): Promise<FetchAllResult<T>> {
  const pageSize = Math.min(options.pageSize ?? SUPABASE_MAX_ROWS, SUPABASE_MAX_ROWS);
  const maxRows = options.maxRows ?? DEFAULT_MAX_ROWS;

  const all: T[] = [];
  let from = 0;

  for (;;) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);

    // A partial read is worse than a failed one: the caller would mail half the
    // list and believe it mailed all of it.
    if (error) return { data: [], error, truncated: false };

    const page = data ?? [];
    all.push(...page);

    if (page.length < pageSize) return { data: all, error: null, truncated: false };
    if (all.length >= maxRows) {
      return { data: all.slice(0, maxRows), error: null, truncated: true };
    }

    from += pageSize;
  }
}
