import { NextRequest } from "next/server";
import { requireDoorAccess } from "@/lib/door-access";
import { loadGuestList } from "@/lib/guest-list";
import { getSupabase } from "@/lib/supabase";

/**
 * GET /api/door/guestlist — tonight's list for whoever holds the door link.
 *
 * The night comes from the signed link, never from the request, so a link cannot
 * be pointed at another event. Names and entry times only: no email, no gender,
 * no history.
 */
export async function GET(request: NextRequest) {
  const access = await requireDoorAccess(request);
  if ("refusal" in access) return access.refusal;

  const guests = await loadGuestList({
    supabase: getSupabase(),
    eventId: access.event.id,
    secret: access.secret,
    detail: "names",
  });
  if (!guests) return Response.json({ error: "Errore database" }, { status: 500 });

  return Response.json(
    { event: { title: access.event.title, eventDate: access.event.event_date }, guests },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}
