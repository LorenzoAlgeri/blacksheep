import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { getSupabase } from "@/lib/supabase";
import { signCheckinToken } from "@/lib/qr-token";
import { renderEventPassPdf } from "@/lib/event-pass";

/**
 * GET /api/events/pass?token=<subscriber token>&event_slug=<slug>
 *
 * Returns the guest's door pass as a PDF. The subscriber token is the same
 * unguessable value already used for confirm/unsubscribe links, so the pass
 * link can be dropped straight into the registration email with no login.
 *
 * The pass exists only for a registration that exists: a confirmed subscriber
 * who is actually on the list for a published event. Everything else is a 404,
 * which also keeps the endpoint from confirming whether an address is on file.
 */

const QuerySchema = z.object({
  token: z.uuid(),
  event_slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .min(3)
    .max(80),
});

export async function GET(request: NextRequest) {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    token: url.searchParams.get("token") ?? "",
    event_slug: url.searchParams.get("event_slug") ?? "",
  });

  if (!parsed.success) {
    return Response.json({ error: "Richiesta non valida" }, { status: 400 });
  }

  const signingSecret = process.env.QR_SIGNING_SECRET;
  if (!signingSecret) {
    console.error("[PASS] Missing QR_SIGNING_SECRET");
    return Response.json({ error: "Errore interno" }, { status: 500 });
  }

  const { token, event_slug: slug } = parsed.data;
  const supabase = getSupabase();

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, name, status")
    .eq("token", token)
    .maybeSingle();

  if (!subscriber || subscriber.status !== "confirmed") {
    return Response.json({ error: "Pass non disponibile" }, { status: 404 });
  }

  const { data: event } = await supabase
    .from("list_events")
    .select("id, title, event_date, venue, status")
    .eq("slug", slug)
    .maybeSingle();

  if (!event || event.status !== "published") {
    return Response.json({ error: "Pass non disponibile" }, { status: 404 });
  }

  const { data: registration } = await supabase
    .from("list_event_registrations")
    .select("id")
    .eq("event_id", event.id)
    .eq("subscriber_id", subscriber.id)
    .maybeSingle();

  if (!registration) {
    return Response.json({ error: "Pass non disponibile" }, { status: 404 });
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  const pdf = await renderEventPassPdf({
    eventTitle: event.title,
    eventDate: event.event_date,
    venue: event.venue,
    guestName: subscriber.name ?? undefined,
    token: signCheckinToken(registration.id, signingSecret),
    siteUrl,
  });

  return new Response(pdf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="pass-${slug}.pdf"`,
      // A pass is personal and tied to one registration: never cached by a
      // proxy, never indexed.
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
