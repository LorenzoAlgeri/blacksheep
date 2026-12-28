import { getResend } from "@/lib/resend";
import type { getSupabase } from "@/lib/supabase";
import { renderConfirmationEmail } from "@/lib/emails/confirmation";
import { isDuplicateSend, sendWithRetry } from "@/lib/send-with-retry";

interface SendConfirmationArgs {
  supabase: ReturnType<typeof getSupabase>;
  subscriber: { id: string; email: string; name?: string | null; token: string };
  /** Identical for every attempt of the same logical email. */
  idempotencyKey: string;
  /** Log prefix of the calling route, e.g. "SUBSCRIBE". */
  logTag: string;
}

async function loadEmailConfig(
  supabase: ReturnType<typeof getSupabase>,
): Promise<{ tagline: string; venue: string }> {
  try {
    const { data } = await supabase
      .from("site_config")
      .select("tagline, venue")
      .eq("id", "main")
      .single();
    if (data) return data;
  } catch {
    // fallback to defaults
  }
  return { tagline: "EVERY MONDAY", venue: "11 Clubroom · Corso Como · Milano" };
}

interface WaitingEvent {
  title: string;
  event_date: string;
  status: string;
  registration_deadline: string | null;
}

/** An event keeps counting as "tonight" for this long after its start time. */
const EVENT_NIGHT_MS = 12 * 60 * 60 * 1000;

/**
 * Title of the nearest event this confirmation will put the person on the list
 * for, by the same rules as /api/confirm. A failed lookup only costs the name of
 * the event in the email, never the email.
 */
async function findWaitingEventTitle(
  supabase: ReturnType<typeof getSupabase>,
  subscriberId: string,
): Promise<string | undefined> {
  try {
    const { data } = await supabase
      .from("pending_event_intents")
      .select("event:list_events(title, event_date, status, registration_deadline)")
      .eq("subscriber_id", subscriberId);

    const now = Date.now();
    // supabase-js types a to-one embed as an array; at runtime it is an object.
    const rows = (data ?? []) as unknown as Array<{ event: WaitingEvent | null }>;
    return rows
      .flatMap(({ event }) => (event ? [event] : []))
      .filter(
        (event) =>
          event.status === "published" &&
          Date.parse(event.event_date) > now - EVENT_NIGHT_MS &&
          (!event.registration_deadline || Date.parse(event.registration_deadline) >= now),
      )
      .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date))[0]?.title;
  } catch {
    return undefined;
  }
}

/**
 * Send the double-opt-in email, retrying transient failures.
 *
 * Everything else waits on this message: without it there is no subscriber, no
 * event registration and no pass. Returns whether it went out, never throws.
 */
export async function sendConfirmationEmail(args: SendConfirmationArgs): Promise<boolean> {
  const { supabase, subscriber, idempotencyKey, logTag } = args;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  // Raw values on purpose: escaping happens inside renderConfirmationEmail.
  // Side by side, so the lookup adds no time an outsider could measure.
  const [config, eventTitle] = await Promise.all([
    loadEmailConfig(supabase),
    findWaitingEventTitle(supabase, subscriber.id),
  ]);

  const resend = getResend();
  const payload = {
    from: process.env.RESEND_FROM_EMAIL ?? "BLACK SHEEP <noreply@blacksheep.community>",
    replyTo: process.env.REPLY_TO_EMAIL ?? undefined,
    to: subscriber.email,
    subject: eventTitle
      ? `Conferma per entrare in lista — ${eventTitle}`
      : "Conferma la tua iscrizione — BLACK SHEEP",
    html: renderConfirmationEmail({
      name: subscriber.name ?? undefined,
      confirmUrl: `${siteUrl}/api/confirm?token=${subscriber.token}`,
      unsubscribeUrl: `${siteUrl}/api/unsubscribe?token=${subscriber.token}`,
      ...config,
      siteUrl,
      eventTitle,
    }),
  };

  const result = await sendWithRetry(() => resend.emails.send(payload, { idempotencyKey }));
  if (!result.error || isDuplicateSend(result.error)) return true;

  // No address and no provider message: both can contain it.
  console.error(`[${logTag}] Confirmation email not sent`, {
    attempts: result.attempts,
    statusCode: result.error.statusCode ?? null,
    code: result.error.name ?? null,
    subscriberId: subscriber.id,
  });
  return false;
}
