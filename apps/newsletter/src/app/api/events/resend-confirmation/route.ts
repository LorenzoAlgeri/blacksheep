import { NextRequest } from "next/server";
import { resendConfirmationSchema } from "@/lib/validations";
import { getSupabase } from "@/lib/supabase";
import { rateLimitResendConfirmEmail, rateLimitResendConfirmIp } from "@/lib/rate-limit";
import { isAllowedOrigin } from "@/lib/origin-check";
import { getClientIp } from "@/lib/client-ip";
import { sendConfirmationEmail } from "@/lib/confirmation-mailer";
import { optInRestartFields } from "@/lib/opt-in";

/**
 * POST /api/events/resend-confirmation — re-issue confirmation email
 * for a subscriber stuck in 'pending' status.
 *
 * Anti-enumeration response: every non-pending case (confirmed,
 * unsubscribed, blocked, missing) returns 200 { ok: true } with NO email
 * sent. A probing attacker cannot tell which addresses are pending vs.
 * which simply don't exist.
 *
 * Two-axis rate limit: 1/min per email (anti-bombing) AND 3/15min per IP
 * (anti-bot enumeration). Both must pass.
 */
export async function POST(request: NextRequest) {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(request);
  if (!rateLimitResendConfirmIp(ip)) {
    return Response.json({ error: "Troppi tentativi. Riprova più tardi." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }

  const parsed = resendConfirmationSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();

  if (!rateLimitResendConfirmEmail(email)) {
    return Response.json(
      { error: "Hai già richiesto un re-invio per questa email. Riprova tra un minuto." },
      { status: 429 },
    );
  }

  const supabase = getSupabase();
  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, name, token, status")
    .eq("email", email)
    .maybeSingle();

  // Anti-enumeration: silent OK for any non-pending subscriber state
  if (!subscriber || subscriber.status !== "pending") {
    return Response.json({ ok: true });
  }

  // A key per request: whoever presses "Reinvia" gets a new email, only the
  // retries of that one request share the key.
  const sent = await sendConfirmationEmail({
    supabase,
    subscriber: { id: subscriber.id, email, name: subscriber.name, token: subscriber.token },
    idempotencyKey: `confirm/${crypto.randomUUID()}`,
    logTag: "RESEND_CONFIRM",
  });

  if (!sent) {
    return Response.json({ error: "Errore nell'invio dell'email." }, { status: 500 });
  }

  // The new link is only worth something if the row survives the nightly sunset
  // sweep, so restart that clock (and only that: the follow-up counters belong
  // to the original cycle). Guarded on 'pending' so a confirm that lands between
  // the lookup and this update is never touched.
  const { error: refreshError } = await supabase
    .from("subscribers")
    .update({ subscribed_at: optInRestartFields().subscribed_at })
    .eq("id", subscriber.id)
    .eq("status", "pending");

  if (refreshError) {
    // The email is already out: log (no address) and still answer ok.
    console.error("[RESEND_CONFIRM] subscribed_at refresh error:", refreshError.message);
  }

  return Response.json({ ok: true });
}
