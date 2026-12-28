import { getResend } from "@/lib/resend";
import type { getSupabase } from "@/lib/supabase";
import { signCheckinToken } from "@/lib/qr-token";
import { isDuplicateSend, sendWithRetry, sendWindow, SEND_WINDOW_MS } from "@/lib/send-with-retry";
import { renderEventRegistrationEmail } from "@/lib/emails/event-registration";

/**
 * The "Sei in lista" email with the door pass, in one place.
 *
 * It used to be copied into the two form routes and missing from the newsletter
 * button, so whoever joined a list from the newsletter never received a pass.
 */

export interface PassSubscriber {
  id: string;
  email: string;
  name?: string | null;
  token: string;
}

export interface PassEvent {
  id: string;
  slug: string;
  title: string;
  event_date: string;
  venue: string;
  description?: string | null;
}

interface SendEventPassArgs {
  subscriber: PassSubscriber;
  event: PassEvent;
  /** Null when the insert did not return the row: the key falls back to the pair. */
  registrationId: string | null;
  /** Log prefix of the calling route, e.g. "EVENTS_REGISTER". */
  logTag: string;
  idempotencyKey?: string;
}

function getSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

/**
 * Link to the door pass PDF. Built only when the signing secret is configured:
 * without it the pass endpoint answers 500, and an email with a dead button is
 * worse than an email with no button.
 */
function buildPassUrlForEmail(siteUrl: string, token: string, slug: string): string | undefined {
  if (!process.env.QR_SIGNING_SECRET) return undefined;
  return `${siteUrl}/api/events/pass?token=${token}&event_slug=${encodeURIComponent(slug)}`;
}

/**
 * The pass's own signed token: the value already printed in the QR. Unlike the
 * subscriber token (which also unsubscribes people) it unlocks the pass and
 * nothing else, so it is the one that may reach a browser or a URL.
 */
export function buildPassToken(registrationId: string | null): string | undefined {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret || !registrationId) return undefined;
  return signCheckinToken(registrationId, secret);
}

/** Pass link for a SCREEN, not for the email. See buildPassToken. */
export function buildPassUrlForScreen(registrationId: string | null): string | undefined {
  const passToken = buildPassToken(registrationId);
  if (!passToken) return undefined;
  return `${getSiteUrl()}/api/events/pass?pass=${encodeURIComponent(passToken)}`;
}

/**
 * Send the pass email. Returns whether it went out; never throws, because the
 * registration is already committed and a mail failure must not undo it.
 */
export async function sendEventPassEmail(args: SendEventPassArgs): Promise<boolean> {
  const { subscriber, event, registrationId, logTag } = args;
  const siteUrl = getSiteUrl();

  const resend = getResend();
  const payload = {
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
      unsubscribeUrl: `${siteUrl}/api/unsubscribe?token=${subscriber.token}`,
      siteUrl,
    }),
  };
  // Same key on every attempt: a retry after a 5xx or a dropped connection may
  // follow a message that was in fact delivered, and must not send it twice.
  const idempotencyKey =
    args.idempotencyKey ??
    (registrationId ? `event-pass/${registrationId}` : `event-pass/${subscriber.id}/${event.id}`);

  const result = await sendWithRetry(() => resend.emails.send(payload, { idempotencyKey }));
  if (!result.error || isDuplicateSend(result.error)) return true;

  // No address and no provider message: both can contain it.
  console.error(`[${logTag}] Pass email not sent`, {
    attempts: result.attempts,
    statusCode: result.error.statusCode ?? null,
    code: result.error.name ?? null,
    subscriberId: subscriber.id,
    eventId: event.id,
  });
  return false;
}

/**
 * For someone already on the list: find their registration and send the pass
 * again. Whoever comes back is usually a person the first email never reached,
 * and until now "sei già in lista" left them with no way to get it.
 *
 * Capped at one email per window per registration, on Resend's side, so it holds
 * across serverless instances. Right after the registration the first send's own
 * key is reused: mail scanners open the newsletter link seconds before the
 * person does, and the two visits must produce one email.
 */
export async function resendEventPassEmail(args: {
  supabase: ReturnType<typeof getSupabase>;
  subscriber: PassSubscriber;
  event: PassEvent;
  logTag: string;
}): Promise<{ registrationId: string | null; sent: boolean }> {
  const { supabase, subscriber, event, logTag } = args;

  const { data: registration } = await supabase
    .from("list_event_registrations")
    .select("id, registered_at")
    .eq("event_id", event.id)
    .eq("subscriber_id", subscriber.id)
    .maybeSingle();

  if (!registration) return { registrationId: null, sent: false };

  const justRegistered =
    Date.now() - new Date(registration.registered_at).getTime() < SEND_WINDOW_MS;

  const sent = await sendEventPassEmail({
    subscriber,
    event,
    registrationId: registration.id,
    logTag,
    idempotencyKey: justRegistered
      ? undefined
      : `event-pass/${registration.id}/again/${sendWindow()}`,
  });
  return { registrationId: registration.id, sent };
}
