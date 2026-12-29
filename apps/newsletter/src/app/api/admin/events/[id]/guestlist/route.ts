import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { loadGuestList } from "@/lib/guest-list";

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

  const guests = await loadGuestList({
    supabase,
    eventId: id,
    secret: signingSecret,
    detail: "full",
  });
  if (!guests) return Response.json({ error: "Errore database" }, { status: 500 });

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
