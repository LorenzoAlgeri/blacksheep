import { NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { getResend } from "@/lib/resend";
import { sendWithRetry } from "@/lib/send-with-retry";
import { renderEventRegistrationEmail } from "@/lib/emails/event-registration";

/**
 * Same pass link as /api/events/register (copied: a route file cannot export
 * helpers). Omitted when the secret is unset, since the pass endpoint would
 * answer 500 and an email with a dead button is worse than one with no button.
 */
function buildPassUrlForEmail(siteUrl: string, token: string, slug: string): string | undefined {
  if (!process.env.QR_SIGNING_SECRET) return undefined;
  return `${siteUrl}/api/events/pass?token=${token}&event_slug=${encodeURIComponent(slug)}`;
}

export async function GET(request: NextRequest) {
  const supabase = getSupabase();
  const token = request.nextUrl.searchParams.get("token");
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!token || !UUID_RE.test(token)) {
    return Response.redirect(new URL("/newsletter/?error=invalid", request.url));
  }

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, email, name, status, token")
    .eq("token", token)
    .single();

  if (!subscriber) {
    return Response.redirect(new URL("/newsletter/?error=invalid", request.url));
  }

  if (subscriber.status === "confirmed") {
    // With the token too: mail scanners often open the link before the person
    // does, who then lands here and still needs a way onto the list.
    return Response.redirect(
      new URL(`/newsletter/confirm?already=true&token=${token}`, request.url),
    );
  }

  // [SEC-001] Whitelist confirm path. Only 'pending' and 'expired' subscribers
  // may flip to 'confirmed'. Expired means "never confirmed within 14 days"
  // (lib/sunset.ts): clicking the link is the consent we were waiting for, only
  // late. Any other state (blocked, unsubscribed, an unknown
  // future enum, NULL) is treated as an invalid token so that:
  //   - admin block decisions are preserved (blocked → not re-confirmed),
  //   - unsubscribed users don't silently re-confirm via a stale link,
  //   - any future status added to the schema fails closed by default.
  if (subscriber.status !== "pending" && subscriber.status !== "expired") {
    return Response.redirect(new URL("/newsletter/?error=invalid", request.url));
  }

  const { error: updateError } = await supabase
    .from("subscribers")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
    .eq("id", subscriber.id);

  if (updateError) {
    console.error("[SUBSCRIBE] Confirm update error:", updateError.message);
    return Response.redirect(new URL("/newsletter/?error=server", request.url));
  }

  // --- Process pending event intents (graceful degradation) ---
  let anyEventProcessed = false;

  try {
    const { data: intents, error: intentsError } = await supabase
      .from("pending_event_intents")
      .select("event_id")
      .eq("subscriber_id", subscriber.id);

    if (intentsError) {
      throw intentsError;
    }

    if (intents && intents.length > 0) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
      const unsubscribeUrl = `${siteUrl}/api/unsubscribe?token=${subscriber.token}`;

      for (const intent of intents) {
        // Load event — must be published with deadline not passed
        const { data: event } = await supabase
          .from("list_events")
          .select("id, slug, title, event_date, venue, description, status, registration_deadline")
          .eq("id", intent.event_id)
          .single();

        if (!event || event.status !== "published") {
          continue; // archived/draft/missing — silently discard
        }

        if (event.registration_deadline && new Date(event.registration_deadline) < new Date()) {
          continue; // deadline passed — silently discard
        }

        // INSERT registration (ON CONFLICT DO NOTHING via unique constraint)
        const { error: insertError } = await supabase.from("list_event_registrations").insert({
          event_id: event.id,
          subscriber_id: subscriber.id,
          source: "form",
        });

        if (insertError) {
          // 23505 = duplicate key → already registered, skip silently
          if (insertError.code !== "23505") {
            console.error("[CONFIRM] Registration insert error:", insertError.message);
          }
          continue;
        }

        // Send event confirmation email. The registration is committed, so a
        // failure here is logged and never undoes it.
        const resend = getResend();
        const emailPayload = {
          from: process.env.RESEND_FROM_EMAIL ?? "BLACK SHEEP <noreply@blacksheep.community>",
          replyTo: process.env.REPLY_TO_EMAIL ?? undefined,
          to: subscriber.email,
          subject: `Sei in lista — ${event.title}`,
          html: renderEventRegistrationEmail({
            passUrl: buildPassUrlForEmail(siteUrl, subscriber.token, event.slug),
            name: subscriber.name ?? undefined,
            eventTitle: event.title,
            eventDate: event.event_date,
            eventVenue: event.venue,
            eventDescription: event.description,
            unsubscribeUrl,
            siteUrl,
          }),
        };
        // Same key on every attempt: a retry after a 5xx or a dropped connection
        // may follow a message that was in fact delivered, and must not send it
        // twice.
        const idempotencyKey = `confirm-event/${subscriber.id}/${event.id}`;

        const emailResult = await sendWithRetry(() =>
          resend.emails.send(emailPayload, { idempotencyKey }),
        );

        if (emailResult.error) {
          // No address and no provider message: both can contain it.
          console.error("[CONFIRM] Event email not sent", {
            attempts: emailResult.attempts,
            statusCode: emailResult.error.statusCode ?? null,
            code: emailResult.error.name ?? null,
            subscriberId: subscriber.id,
            eventId: event.id,
          });
        }

        anyEventProcessed = true;
      }

      // Clean up all intents for this subscriber regardless of outcome
      await supabase.from("pending_event_intents").delete().eq("subscriber_id", subscriber.id);
    }
  } catch (err) {
    // Intent processing failed — subscriber is still confirmed (graceful degradation)
    console.error("[CONFIRM] Intent processing error:", err);
  }

  // The token travels on to the confirm page so it can offer the optional
  // phone/Instagram step and one-click access to the open lists. It is the same token that was already in the URL the
  // person just clicked — no new exposure.
  const confirmParams = new URLSearchParams({ token });
  if (anyEventProcessed) confirmParams.set("event", "true");
  const redirectUrl = `/newsletter/confirm?${confirmParams.toString()}`;

  return Response.redirect(new URL(redirectUrl, request.url));
}
