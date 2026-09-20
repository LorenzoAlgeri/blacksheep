import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { getSupabase } from "@/lib/supabase";
import { signCheckinToken, verifyCheckinToken } from "@/lib/qr-token";
import { renderEventPassPdf } from "@/lib/event-pass";

/**
 * Returns the guest's door pass as a PDF. Two ways in, for two situations:
 *
 *   ?token=<subscriber token>&event_slug=<slug>
 *     The link inside the registration email. The subscriber token is the same
 *     unguessable value used for confirm/unsubscribe, which is acceptable in an
 *     email: it only reaches the inbox that owns it. Kept working forever, the
 *     links already sent depend on it.
 *
 *   ?pass=<signed pass token>
 *     The button on the confirmation screen, added 2026-09-20. That screen runs
 *     in the browser, and handing it the subscriber token would mean any caller
 *     who knows an email address could read it out of the registration response
 *     and unsubscribe that person. The pass token grants exactly one thing
 *     instead - this pass - and it is the same value already printed in the QR,
 *     so it adds no capability the pass itself does not already carry.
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
  const passToken = url.searchParams.get("pass");

  const signingSecret = process.env.QR_SIGNING_SECRET;
  if (!signingSecret) {
    console.error("[PASS] Missing QR_SIGNING_SECRET");
    return Response.json({ error: "Errore interno" }, { status: 500 });
  }

  const supabase = getSupabase();
  const notFound = () => Response.json({ error: "Pass non disponibile" }, { status: 404 });

  let registrationId: string;
  let subscriberId: string;
  let eventId: string;
  let slug: string;

  if (passToken) {
    // Confirmation-screen path: the signed token already identifies the row.
    const verified = verifyCheckinToken(passToken, signingSecret);
    if (!verified.valid) return notFound();

    const { data: registration } = await supabase
      .from("list_event_registrations")
      .select("id, event_id, subscriber_id")
      .eq("id", verified.registrationId)
      .maybeSingle();

    if (!registration) return notFound();

    registrationId = registration.id;
    subscriberId = registration.subscriber_id;
    eventId = registration.event_id;
    slug = "evento";
  } else {
    // Email path: subscriber token plus slug, exactly as the sent links carry it.
    const parsed = QuerySchema.safeParse({
      token: url.searchParams.get("token") ?? "",
      event_slug: url.searchParams.get("event_slug") ?? "",
    });
    if (!parsed.success) {
      return Response.json({ error: "Richiesta non valida" }, { status: 400 });
    }

    const { data: emailSubscriber } = await supabase
      .from("subscribers")
      .select("id, name, status")
      .eq("token", parsed.data.token)
      .maybeSingle();

    if (!emailSubscriber || emailSubscriber.status !== "confirmed") return notFound();

    const { data: emailEvent } = await supabase
      .from("list_events")
      .select("id, title, event_date, venue, status")
      .eq("slug", parsed.data.event_slug)
      .maybeSingle();

    if (!emailEvent || emailEvent.status !== "published") return notFound();

    const { data: registration } = await supabase
      .from("list_event_registrations")
      .select("id")
      .eq("event_id", emailEvent.id)
      .eq("subscriber_id", emailSubscriber.id)
      .maybeSingle();

    if (!registration) return notFound();

    registrationId = registration.id;
    subscriberId = emailSubscriber.id;
    eventId = emailEvent.id;
    slug = parsed.data.event_slug;
  }

  // Both paths converge here: whoever asked, the pass is only issued for a
  // published event and a confirmed subscriber.
  const { data: event } = await supabase
    .from("list_events")
    .select("id, slug, title, event_date, venue, status")
    .eq("id", eventId)
    .maybeSingle();

  if (!event || event.status !== "published") return notFound();
  if (event.slug) slug = event.slug;

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, name, status")
    .eq("id", subscriberId)
    .maybeSingle();

  if (!subscriber || subscriber.status !== "confirmed") return notFound();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  const pdf = await renderEventPassPdf({
    eventTitle: event.title,
    eventDate: event.event_date,
    venue: event.venue,
    guestName: subscriber.name ?? undefined,
    token: signCheckinToken(registrationId, signingSecret),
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
