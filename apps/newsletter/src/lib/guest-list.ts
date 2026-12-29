import type { SupabaseClient } from "@supabase/supabase-js";
import type { GuestEntry } from "@/lib/checkin-scan";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { signCheckinToken } from "@/lib/qr-token";
import { tallyEventCounts } from "@/lib/registration-counts";

/**
 * Tonight's guest list, as the door phone downloads it.
 *
 * `full` is for the admin scanner: email, gender and history help the staff tell
 * a real guest from someone holding a forwarded screenshot. `names` is for the
 * door link, which anyone it is forwarded to can open: name and entry time only,
 * and the rest is not even read from the database.
 */
export type GuestDetail = "full" | "names";

type RegistrationRow = {
  id: string;
  subscriber_id: string;
  subscriber: { name: string | null; gender?: string | null; email?: string | null } | null;
};

/** Postgres rejects an `in` list that makes the URL too long. */
const ID_CHUNK = 200;

export async function loadGuestList({
  supabase,
  eventId,
  secret,
  detail,
}: {
  supabase: SupabaseClient;
  eventId: string;
  secret: string;
  detail: GuestDetail;
}): Promise<GuestEntry[] | null> {
  // Paged: a sold-out night can pass the 1000-row cap, and a truncated list
  // turns a guest who is on it into "NON IN LISTA" at the door.
  const { data: registrationRows, error } = await fetchAllRows((from, to) =>
    supabase
      .from("list_event_registrations")
      .select(
        detail === "full"
          ? "id, subscriber_id, subscriber:subscribers(name, gender, email)"
          : "id, subscriber_id, subscriber:subscribers(name)",
      )
      .eq("event_id", eventId)
      .range(from, to),
  );
  const registrations = registrationRows as unknown as RegistrationRow[];

  if (error) {
    console.error("[GUESTLIST] Registrations error:", error.message);
    return null;
  }

  const { data: attendance } = await fetchAllRows<{ subscriber_id: string; attended_at: string }>(
    (from, to) =>
      supabase
        .from("event_attendance")
        .select("subscriber_id, attended_at")
        .eq("event_id", eventId)
        .range(from, to),
  );

  const attendedBySubscriber = new Map(
    attendance.map((row) => [row.subscriber_id, row.attended_at]),
  );

  const { registered, attended } =
    detail === "full"
      ? await countHistory(supabase, [
          ...new Set(registrations.map((r) => r.subscriber_id).filter(Boolean)),
        ])
      : { registered: null, attended: null };

  return registrations.map((row) => ({
    registrationId: row.id,
    token: signCheckinToken(row.id, secret),
    name: row.subscriber?.name ?? null,
    gender: detail === "full" ? (row.subscriber?.gender ?? null) : null,
    email: detail === "full" ? (row.subscriber?.email ?? null) : null,
    registrationsCount: registered ? (registered.get(row.subscriber_id) ?? 0) : null,
    attendanceCount: attended ? (attended.get(row.subscriber_id) ?? 0) : null,
    attendedAt: attendedBySubscriber.get(row.subscriber_id) ?? null,
  }));
}

async function countHistory(supabase: SupabaseClient, subscriberIds: string[]) {
  // How many nights each of tonight's guests has behind them. Counted over ALL
  // events, not this one, which is why these queries have no event filter.
  //
  // A failure here must not cost the door its guest list: the counts are
  // context, the list is the job. On error the map stays null and the panel
  // shows nothing instead of a confident "0", which would read as "first time
  // here" for a regular.
  async function countAcrossAllEvents(table: string): Promise<Map<string, number> | null> {
    const rows: { subscriber_id: string | null }[] = [];
    for (let i = 0; i < subscriberIds.length; i += ID_CHUNK) {
      const chunk = subscriberIds.slice(i, i + ID_CHUNK);
      const { data, error: countError } = await fetchAllRows<{ subscriber_id: string | null }>(
        (from, to) =>
          supabase.from(table).select("subscriber_id").in("subscriber_id", chunk).range(from, to),
      );
      if (countError) {
        console.error(`[GUESTLIST] ${table} history error:`, countError.message);
        return null;
      }
      rows.push(...data);
    }
    return tallyEventCounts(rows);
  }

  const [registered, attended] = await Promise.all([
    countAcrossAllEvents("list_event_registrations"),
    countAcrossAllEvents("event_attendance"),
  ]);
  return { registered, attended };
}
