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
  let tagline = "EVERY MONDAY";
  let venue = "11 Clubroom · Corso Como · Milano";
  try {
    const { data: cfg } = await supabase
      .from("site_config")
      .select("tagline, venue")
      .eq("id", "main")
      .single();
    if (cfg) {
      tagline = cfg.tagline;
      venue = cfg.venue;
    }
  } catch {
    // fallback to defaults
  }

  const resend = getResend();
  const payload = {
    from: process.env.RESEND_FROM_EMAIL ?? "BLACK SHEEP <noreply@blacksheep.community>",
    replyTo: process.env.REPLY_TO_EMAIL ?? undefined,
    to: subscriber.email,
    subject: "Conferma la tua iscrizione — BLACK SHEEP",
    html: renderConfirmationEmail({
      name: subscriber.name ?? undefined,
      confirmUrl: `${siteUrl}/api/confirm?token=${subscriber.token}`,
      unsubscribeUrl: `${siteUrl}/api/unsubscribe?token=${subscriber.token}`,
      tagline,
      venue,
      siteUrl,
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
