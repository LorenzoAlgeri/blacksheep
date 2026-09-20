import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { signCheckinToken } from "@/lib/qr-token";
import type { GuestEntry } from "@/lib/checkin-scan";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { tallyEventCounts } from "@/lib/registration-counts";

/**
 * GET /api/admin/events/[id]/guestlist — the list the door app downloads
 * before the doors open.
 *
 * Everything the phone needs to decide on its own, and nothing more: the signed
 * token to match against the QR, the name to greet the guest, the gender (the
 * door often counts it), who is already inside, and — since 2026-09-20, at
 * Lorenzo's request — the email and the person's history, so the door can tell
 * a real guest from someone holding a forwarded screenshot.
 *
 * That last part is a deliberate trade: this response now carries the email of
 * everyone registered for tonight, and the door app keeps it in the phone's
 * local storage so it still works with no network. The exposure is bounded to
 * one event's registrants and the endpoint stays behind admin auth and
 * no-store, but a lost door phone now means a lost list of tonight's emails.
 */

interface RouteContext {
  params: Promise<{ id: string }>;
}

type RegistrationRow = {
  id: string;
  subscriber_id: string;
  subscriber: { name: string | null; gender: string | null; email: string | null } | null;
};

/** Postgres rejects an `in` list that makes the URL too long. */
const ID_CHUNK = 200;

export async function GET(_request: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const signingSecret = process.env.QR_SIGNING_SECRET;
  if (!signingSecret) {
    console.error("[GUESTLIST] Missing QR_SIGNING_SECRET");
    return Response.json({ error: "Errore interno" }, { status: 500 });
  }

  const { id } = await ctx.params;
  const supabase = getSupabase();

  const { data: event } = await supabase
    .from("list_events")
    .select("id, slug, title, event_date")
    .eq("id", id)
    .maybeSingle();

  if (!event) {
    return Response.json({ error: "Evento non trovato" }, { status: 404 });
  }

  // Paged: a sold-out night can pass the 1000-row cap, and a truncated list
  // turns a guest who is on it into "NON IN LISTA" at the door.
  const { data: registrationRows, error } = await fetchAllRows((from, to) =>
    supabase
      .from("list_event_registrations")
      .select("id, subscriber_id, subscriber:subscribers(name, gender, email)")
      .eq("event_id", id)
      .range(from, to),
  );
  const registrations = registrationRows as unknown as RegistrationRow[];

  if (error) {
    console.error("[GUESTLIST] Registrations error:", error.message);
    return Response.json({ error: "Errore database" }, { status: 500 });
  }

  const { data: attendance } = await fetchAllRows<{ subscriber_id: string; attended_at: string }>(
    (from, to) =>
      supabase
        .from("event_attendance")
        .select("subscriber_id, attended_at")
        .eq("event_id", id)
        .range(from, to),
  );

  const attendedBySubscriber = new Map(
    attendance.map((row) => [row.subscriber_id, row.attended_at]),
  );

  // How many nights each of tonight's guests has behind them. Counted over ALL
  // events, not this one, which is why these queries have no event filter.
  //
  // A failure here must not cost the door its guest list: the counts are
  // context, the list is the job. On error the map stays null and the panel
  // shows nothing instead of a confident "0", which would read as "first time
  // here" for a regular.
  const subscriberIds = [...new Set(registrations.map((r) => r.subscriber_id).filter(Boolean))];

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

  const [registrationCounts, attendanceCounts] = await Promise.all([
    countAcrossAllEvents("list_event_registrations"),
    countAcrossAllEvents("event_attendance"),
  ]);

  const guests: GuestEntry[] = registrations.map((row) => ({
    registrationId: row.id,
    token: signCheckinToken(row.id, signingSecret),
    name: row.subscriber?.name ?? null,
    gender: row.subscriber?.gender ?? null,
    email: row.subscriber?.email ?? null,
    registrationsCount: registrationCounts
      ? (registrationCounts.get(row.subscriber_id) ?? 0)
      : null,
    attendanceCount: attendanceCounts ? (attendanceCounts.get(row.subscriber_id) ?? 0) : null,
    attendedAt: attendedBySubscriber.get(row.subscriber_id) ?? null,
  }));

  return Response.json(
    {
      event: {
        id: event.id,
        slug: event.slug,
        title: event.title,
        eventDate: event.event_date,
      },
      guests,
    },
    {
      headers: {
        // The list is a snapshot of who is on the door tonight: never cached by
        // a proxy, never indexed.
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
