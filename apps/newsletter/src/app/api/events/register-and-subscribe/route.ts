import { NextRequest } from "next/server";
import { registerAndSubscribeSchema } from "@/lib/validations";
import { getSupabase } from "@/lib/supabase";
import { rateLimitRegisterAndSubscribe } from "@/lib/rate-limit";
import { isAllowedOrigin } from "@/lib/origin-check";
import { getClientIp, getUserAgent } from "@/lib/client-ip";
import { sendConfirmationEmail } from "@/lib/confirmation-mailer";
import {
  buildPassUrlForScreen,
  resendEventPassEmail,
  sendEventPassEmail,
} from "@/lib/event-pass-email";
import { optInRestartFields } from "@/lib/opt-in";

/**
 * POST /api/events/register-and-subscribe — combined newsletter subscription +
 * event registration for non-subscribers.
 *
 * For brand-new / unsubscribed / pending users:
 *  1. Upsert as `pending` subscriber (same logic as /api/subscribe)
 *  2. Queue intent in `pending_event_intents` (processed on double-opt-in)
 *  3. Send confirmation email
 *  4. Return { status: "pending_confirmation" }
 *
 * Edge case: if the subscriber is already `confirmed`, register directly to
 * the event and return { status: "registered" }.
 *
 * Anti-enumeration: blocked subscribers receive { status: "no_subscriber" }
 * so an attacker cannot distinguish blocked from non-existent.
 */
export async function POST(request: NextRequest) {
  // 1. Feature flag
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  // 2. Origin check (CSRF defense for anonymous POST)
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Rate limit
  const ip = getClientIp(request);
  if (!rateLimitRegisterAndSubscribe(ip)) {
    return Response.json({ error: "Troppi tentativi. Riprova tra un minuto." }, { status: 429 });
  }

  // 4. Parse JSON body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }

  // 5. Validate with Zod schema
  const parsed = registerAndSubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  // 6. Honeypot: silently accept without doing anything
  if (parsed.data.website) {
    return Response.json({ success: true, status: "pending_confirmation" });
  }

  const supabase = getSupabase();
  const userAgent = getUserAgent(request);
  const email = parsed.data.email.toLowerCase();
  const { eventId, name, gender, phone, instagram } = parsed.data;

  // 7. Lookup event — must exist, be published, and deadline not passed
  const { data: event, error: eventError } = await supabase
    .from("list_events")
    .select(
      "id, slug, title, event_date, venue, description, status, registration_deadline, capacity",
    )
    .eq("id", eventId)
    .single();

  if (eventError || !event || event.status !== "published") {
    return Response.json({ error: "Evento non disponibile" }, { status: 404 });
  }

  if (event.registration_deadline && new Date(event.registration_deadline) < new Date()) {
    return Response.json({ error: "Iscrizioni chiuse" }, { status: 403 });
  }

  // 7b. Capacity, same rule as /api/events/register: NULL means open list.
  //     Checked before creating a pending subscriber, so nobody is asked to
  //     confirm an email for a list they cannot get into.
  if (typeof event.capacity === "number") {
    const { count, error: countError } = await supabase
      .from("list_event_registrations")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);

    if (countError) {
      console.error("[REGISTER_AND_SUBSCRIBE] Capacity count error:", countError.message);
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }

    if ((count ?? 0) >= event.capacity) {
      return Response.json({ error: "La lista per questa data è piena." }, { status: 403 });
    }
  }

  // 8. Lookup subscriber by lowercase email
  const { data: subscriber, error: subError } = await supabase
    .from("subscribers")
    .select("id, name, status, token, gender, phone, instagram_handle")
    .eq("email", email)
    .maybeSingle();

  if (subError) {
    console.error(
      "[REGISTER_AND_SUBSCRIBE] Subscriber lookup error:",
      subError.message,
      subError.code,
    );
    return Response.json({ error: "Errore interno." }, { status: 500 });
  }

  // 9. Branch on subscriber state
  if (subscriber?.status === "blocked") {
    // Anti-enumeration: blocked → same shape as missing
    return Response.json({
      status: "no_subscriber",
      message: "Iscriviti prima alla newsletter, poi potrai registrarti alla lista.",
    });
  }

  if (subscriber?.status === "confirmed") {
    // Already confirmed → register directly to event

    // Backfill only what is missing: this form is often the first time a
    // long-standing subscriber gives a phone number, but a value already on
    // file wins over whatever was typed at the door.
    const backfill: Record<string, string> = {};
    if (!subscriber.gender && gender) backfill.gender = gender;
    if (!subscriber.phone && phone) backfill.phone = phone;
    if (!subscriber.instagram_handle && instagram) backfill.instagram_handle = instagram;

    if (Object.keys(backfill).length > 0) {
      const { error: backfillError } = await supabase
        .from("subscribers")
        .update(backfill)
        .eq("id", subscriber.id);
      if (backfillError) {
        console.error("[REGISTER_AND_SUBSCRIBE] Backfill error:", backfillError.message);
        return Response.json({ error: "Errore interno." }, { status: 500 });
      }
    }

    const passSubscriber = {
      id: subscriber.id,
      email,
      name: subscriber.name,
      token: subscriber.token,
    };

    // INSERT event registration
    const { data: insertedRegistration, error: insertError } = await supabase
      .from("list_event_registrations")
      .insert({
        event_id: event.id,
        subscriber_id: subscriber.id,
        source: "form",
        ip,
        user_agent: userAgent,
        consent_version: "1.0",
      })
      // The id comes back so the confirmation screen can offer the pass with no
      // second round trip and without ever seeing the subscriber token.
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        // To the registered inbox only, same rule as /api/events/register.
        const { sent } = await resendEventPassEmail({
          supabase,
          subscriber: passSubscriber,
          event,
          logTag: "REGISTER_AND_SUBSCRIBE",
        });
        return Response.json({
          status: "already_registered",
          message: "Sei già iscritto a questo evento",
          eventTitle: event.title,
          eventDate: event.event_date,
          passEmailSent: sent,
        });
      }
      console.error(
        "[REGISTER_AND_SUBSCRIBE] Insert error:",
        insertError.message,
        insertError.code,
      );
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }

    // Send the pass. The registration is committed, so a failure here is logged
    // and never rolled back; the screen already offers the pass.
    const registrationId = insertedRegistration?.id ?? null;
    await sendEventPassEmail({
      subscriber: passSubscriber,
      event,
      registrationId,
      logTag: "REGISTER_AND_SUBSCRIBE",
    });

    return Response.json({
      status: "registered",
      eventTitle: event.title,
      eventDate: event.event_date,
      // Shown in the confirmation dialog, which people screenshot and show at
      // the door: a screenshot without a name on it works for a whole group.
      guestName: subscriber.name ?? null,
      passUrl: buildPassUrlForScreen(registrationId),
    });
  }

  // pending / new / unsubscribed / expired → upsert as pending subscriber. A fresh
  // confirmation email is a new opt-in, so the sunset/follow-up cycle restarts.
  // Exception: someone already pending only gets the sunset clock restarted. The
  // follow-up counters stay (columns omitted from an upsert are left untouched),
  // otherwise re-submitting a known address every 49h would reset the reminder
  // cap and let the cron mail it indefinitely.
  const restartFields =
    subscriber?.status === "pending"
      ? { subscribed_at: optInRestartFields().subscribed_at }
      : optInRestartFields();
  // phone is guaranteed by the schema here; instagram is only sent when given.
  const contactFields: Record<string, string> = { phone };
  if (instagram) contactFields.instagram_handle = instagram;

  const { data: upserted, error: dbError } = await supabase
    .from("subscribers")
    .upsert(
      {
        email,
        name,
        gender,
        ...contactFields,
        status: "pending",
        ...restartFields,
        subscribed_ip: ip,
        subscribed_user_agent: userAgent,
        consent_version: "1.0",
      },
      { onConflict: "email" },
    )
    .select("id, token")
    .single();

  if (dbError) {
    console.error(
      "[REGISTER_AND_SUBSCRIBE] Supabase upsert error:",
      dbError.message,
      dbError.code,
      dbError.details,
    );
    return Response.json({ error: "Errore interno. Riprova." }, { status: 500 });
  }

  // Queue event intent (processed after confirmation via /api/confirm)
  const { error: intentError } = await supabase.from("pending_event_intents").insert({
    subscriber_id: upserted.id,
    event_id: event.id,
  });

  if (intentError) {
    // ON CONFLICT DO NOTHING at DB level; log other errors
    if (intentError.code !== "23505") {
      console.error(
        "[REGISTER_AND_SUBSCRIBE] Intent insert error:",
        intentError.message,
        intentError.code,
      );
    }
  }

  // Send double-opt-in confirmation email. A key per request: every submission
  // sends its own email (as before), only the retries of one share it.
  const sent = await sendConfirmationEmail({
    supabase,
    subscriber: { id: upserted.id, email, name, token: upserted.token },
    idempotencyKey: `confirm/${crypto.randomUUID()}`,
    logTag: "REGISTER_AND_SUBSCRIBE",
  });

  if (!sent) {
    return Response.json({ error: "Errore nell'invio dell'email. Riprova." }, { status: 500 });
  }

  return Response.json({ success: true, status: "pending_confirmation" });
}
