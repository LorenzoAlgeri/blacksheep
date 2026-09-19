import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { signCheckinToken } from "@/lib/qr-token";
import type { GuestEntry } from "@/lib/checkin-scan";
import { fetchAllRows } from "@/lib/fetch-all-rows";

/**
 * GET /api/admin/events/[id]/guestlist — the list the door app downloads
 * before the doors open.
 *
 * Everything the phone needs to decide on its own, and nothing more: the signed
 * token to match against the QR, the name to greet the guest, the gender (the
 * door often counts it), and who is already inside. Email addresses stay on the
 * server — the door device gets carried around, lent out and sometimes lost.
 */

interface RouteContext {
  params: Promise<{ id: string }>;
}

type RegistrationRow = {
  id: string;
  subscriber_id: string;
  subscriber: { name: string | null; gender: string | null } | null;
};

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
      .select("id, subscriber_id, subscriber:subscribers(name, gender)")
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

  const guests: GuestEntry[] = registrations.map((row) => ({
    registrationId: row.id,
    token: signCheckinToken(row.id, signingSecret),
    name: row.subscriber?.name ?? null,
    gender: row.subscriber?.gender ?? null,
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
