import { NextRequest } from "next/server";
import { subscribeSchema } from "@/lib/validations";
import { getSupabase } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/client-ip";
import { sendConfirmationEmail } from "@/lib/confirmation-mailer";
import { sendWindow } from "@/lib/send-with-retry";
import { optInRestartFields } from "@/lib/opt-in";

export async function POST(request: NextRequest) {
  const supabase = getSupabase();
  // Rate limit by IP — getClientIp normalises proxy chains (SEC-008).
  const ip = getClientIp(request);
  if (!rateLimit(ip)) {
    return Response.json({ error: "Troppi tentativi. Riprova tra un minuto." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }
  const parsed = subscribeSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  // Honeypot: if "website" field has content, it's a bot
  if (parsed.data.website) {
    // Return 200 to not reveal the honeypot
    return Response.json({ success: true });
  }

  const email = parsed.data.email.toLowerCase();
  const { name, gender, phone, instagram } = parsed.data;

  // GDPR: capture consent metadata for audit trail
  const subscribedIp = ip;
  const subscribedUserAgent = getUserAgent(request);
  const consentVersion = "1.0";

  // Check if subscriber already exists
  const { data: existing } = await supabase
    .from("subscribers")
    .select("id, name, token, status")
    .eq("email", email)
    .single();

  // Anti-enumeration timing normalization [SEC-MED-05]: early-exit paths run
  // the same async DB work as the new-subscriber path so response time cannot
  // be used to distinguish subscriber states. Parallel queries match the cost
  // of the upsert + site_config fetch performed for new subscribers.
  async function timingNormalize(): Promise<void> {
    await Promise.all([
      supabase.from("subscribers").select("id").eq("email", email).maybeSingle(),
      supabase.from("site_config").select("tagline, venue").eq("id", "main").maybeSingle(),
    ]);
  }

  // If blocked by admin, silently reject (don't reveal blocked state)
  if (existing?.status === "blocked") {
    await timingNormalize();
    return Response.json({ success: true });
  }

  // If already confirmed, return success silently (no-op)
  if (existing?.status === "confirmed") {
    await timingNormalize();
    return Response.json({ success: true });
  }

  // One email per window for each address, whatever IP or instance the request
  // comes from: Resend drops the ones that repeat the key (anti-bombing).
  const sendConfirmation = (subscriber: { id: string; name: string | null; token: string }) =>
    sendConfirmationEmail({
      supabase,
      subscriber: { ...subscriber, email },
      idempotencyKey: `confirm/${subscriber.id}/${sendWindow()}`,
      logTag: "SUBSCRIBE",
    });
  const emailFailed = () =>
    Response.json({ error: "Errore nell'invio dell'email. Riprova." }, { status: 500 });

  // Already pending: whoever fills the form again is someone the first email
  // never reached (or never left: the row is written before the send), so send
  // it again. The row stays as it is, except for the 14-day sunset clock: a new
  // link must not die the same night.
  if (existing?.status === "pending") {
    if (!(await sendConfirmation(existing))) return emailFailed();

    const { error: refreshError } = await supabase
      .from("subscribers")
      .update({ subscribed_at: optInRestartFields().subscribed_at })
      .eq("id", existing.id)
      .eq("status", "pending");
    if (refreshError) {
      // The email is already out: log (no address) and still answer ok.
      console.error("[SUBSCRIBE] subscribed_at refresh error:", refreshError.message);
    }
    return Response.json({ success: true });
  }

  // Only send the optional contact fields that were actually provided: an
  // upsert with `phone: undefined` would wipe a number collected at an event.
  const contactFields: Record<string, string> = {};
  if (phone) contactFields.phone = phone;
  if (instagram) contactFields.instagram_handle = instagram;

  // Insert or update subscriber (for new, unsubscribed or expired users). A fresh
  // confirmation email is a new opt-in, so the sunset/follow-up cycle restarts.
  const { data: subscriber, error: dbError } = await supabase
    .from("subscribers")
    .upsert(
      {
        email,
        name,
        gender,
        ...contactFields,
        status: "pending",
        ...optInRestartFields(),
        subscribed_ip: subscribedIp,
        subscribed_user_agent: subscribedUserAgent,
        consent_version: consentVersion,
      },
      { onConflict: "email" },
    )
    .select("id, name, token")
    .single();

  if (dbError) {
    console.error("[SUBSCRIBE] Supabase error:", dbError.message, dbError.code, dbError.details);
    return Response.json({ error: "Errore interno. Riprova." }, { status: 500 });
  }

  if (!(await sendConfirmation(subscriber))) return emailFailed();

  return Response.json({ success: true });
}
