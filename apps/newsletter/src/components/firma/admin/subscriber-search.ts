/**
 * B16 — client-side match for the subscriber search pill. It only sees the
 * rows already loaded in the page (no server search exists yet).
 */
export interface SearchableRow {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  instagram?: string | null;
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export function matchesQuery(row: SearchableRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const text = [row.email, row.name].filter(Boolean).join(" ").toLowerCase();
  if (text.includes(q)) return true;

  const handle = q.replace(/^@/, "");
  if (row.instagram && handle && row.instagram.toLowerCase().replace(/^@/, "").includes(handle)) {
    return true;
  }

  const qDigits = digits(q);
  if (row.phone && qDigits.length >= 3 && digits(row.phone).includes(qDigits)) return true;

  return false;
}
