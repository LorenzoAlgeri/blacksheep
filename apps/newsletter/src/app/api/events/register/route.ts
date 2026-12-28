import { NextRequest } from "next/server";
import { eventRegisterSchema } from "@/lib/validations";
import { getSupabase } from "@/lib/supabase";
import { rateLimitEventRegister } from "@/lib/rate-limit";
import { isAllowedOrigin } from "@/lib/origin-check";
import { getClientIp, getUserAgent } from "@/lib/client-ip";
import {
  buildPassUrlForScreen,
  resendEventPassEmail,
  sendEventPassEmail,
} from "@/lib/event-pass-email";

/**
 * POST /api/events/register — public BlackSheep List event registration.
 *
 * The 4 lookup branches are the heart of the UX. They all return HTTP 200
 * (with status field in the body) because they are not errors — they are
 * application states. Real errors (rate-limit, validation, missing event,
 * DB failure) use the appropriate 4xx/5xx code.
 *
 * Anti-enumeration: blocked subscribers receive the same shape as
 * non-existent ones (no_subscriber); a probing attacker cannot tell from
 * the response whether an email is in the system or banned.
 */
export async function POST(request: NextRequest) {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(request);
  if (!rateLimitEventRegister(ip)) {
    return Response.json({ error: "Troppi tentativi. Riprova tra un minuto." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }

  const parsed = eventRegisterSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  // Honeypot: silently accept "registered" without doing anything
  if (parsed.data.website) {
    return Response.json({ success: true, status: "registered" });
  }

  const supabase = getSupabase();
  const userAgent = getUserAgent(request);
  const email = parsed.data.email.toLowerCase();
  const { eventId } = parsed.data;

  // 1. Lookup the event — must exist and be published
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

  // 1b. Capacity. NULL means an open list. The count is read just before the
  //     insert: two people registering in the same instant can still both get
  //     in, which at a door with a soft cap is preferable to refusing someone
  //     who was in time.
  if (typeof event.capacity === "number") {
    const { count, error: countError } = await supabase
      .from("list_event_registrations")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id);

    if (countError) {
      console.error("[EVENTS_REGISTER] Capacity count error:", countError.message);
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }

    if ((count ?? 0) >= event.capacity) {
      return Response.json({ error: "La lista per questa data è piena." }, { status: 403 });
    }
  }

  // 2. Lookup the subscriber by lowercase email
  const { data: subscriber, error: subError } = await supabase
    .from("subscribers")
    .select("id, name, status, token, gender, phone, instagram_handle")
    .eq("email", email)
    .maybeSingle();

  if (subError) {
    console.error("[EVENTS_REGISTER] Subscriber lookup error:", subError.message, subError.code);
    return Response.json({ error: "Errore interno." }, { status: 500 });
  }

  // 3. Branch on subscriber state
  if (!subscriber || subscriber.status === "blocked") {
    // Anti-enumeration: blocked → same shape as missing
    return Response.json({
      status: "no_subscriber",
      message: "Iscriviti prima alla newsletter, poi potrai registrarti alla lista.",
    });
  }

  const isPending = subscriber.status === "pending";

  if (!isPending && subscriber.status !== "confirmed") {
    // unsubscribed / unknown → same anti-enumeration shape
    return Response.json({
      status: "no_subscriber",
      message: "Iscriviti prima alla newsletter, poi potrai registrarti alla lista.",
    });
  }

  // 3b. pending → keep the request, or it is lost: /api/confirm registers people
  //     for the events queued here and nothing else. Saved before the gates
  //     below, so whoever gives up at the phone question still gets in.
  if (isPending) {
    const { error: intentError } = await supabase.from("pending_event_intents").insert({
      subscriber_id: subscriber.id,
      event_id: event.id,
    });
    // 23505: already queued by an earlier attempt.
    if (intentError && intentError.code !== "23505") {
      console.error("[EVENTS_REGISTER] Intent insert error:", intentError.message);
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }
  }

  // 4. check gender (required since 2026-05; legacy users may not have it)
  const incomingGender = parsed.data.gender ?? null;
  if (!subscriber.gender) {
    if (!incomingGender) {
      return Response.json({ status: "gender_required" });
    }
    // Atomic: update gender before registering
    const { error: genderError } = await supabase
      .from("subscribers")
      .update({ gender: incomingGender })
      .eq("id", subscriber.id);
    if (genderError) {
      console.error("[EVENTS_REGISTER] Gender update error:", genderError.message);
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }
  }

  // 4b. phone gate. An event registration must always end with a
  // reachable number on file (decision D1): WhatsApp is the channel that gets
  // read the night of the event. Legacy subscribers are asked once, here.
  const incomingPhone = parsed.data.phone ?? null;
  const incomingInstagram = parsed.data.instagram ?? null;

  if (!subscriber.phone && !incomingPhone) {
    return Response.json({ status: "phone_required" });
  }

  const contactUpdate: Record<string, string> = {};
  if (!subscriber.phone && incomingPhone) contactUpdate.phone = incomingPhone;
  if (!subscriber.instagram_handle && incomingInstagram) {
    contactUpdate.instagram_handle = incomingInstagram;
  }

  if (Object.keys(contactUpdate).length > 0) {
    const { error: contactError } = await supabase
      .from("subscribers")
      .update(contactUpdate)
      .eq("id", subscriber.id);
    if (contactError) {
      console.error("[EVENTS_REGISTER] Contact update error:", contactError.message);
      return Response.json({ error: "Errore interno." }, { status: 500 });
    }
  }

  if (isPending) {
    return Response.json({
      status: "pending_subscriber",
      message: "Richiesta salvata. Conferma la tua email per entrare in lista.",
    });
  }

  const passSubscriber = {
    id: subscriber.id,
    email,
    name: subscriber.name,
    token: subscriber.token,
  };

  // 5. INSERT registration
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
      // The pass goes to the registered inbox and never into this response:
      // anyone can type someone else's address in the form.
      const { sent } = await resendEventPassEmail({
        supabase,
        subscriber: passSubscriber,
        event,
        logTag: "EVENTS_REGISTER",
      });
      return Response.json({
        status: "already_registered",
        message: "Sei già iscritto a questo evento",
        eventTitle: event.title,
        eventDate: event.event_date,
        passEmailSent: sent,
      });
    }
    console.error("[EVENTS_REGISTER] Insert error:", insertError.message, insertError.code);
    return Response.json({ error: "Errore interno." }, { status: 500 });
  }

  // 6. Send the pass. The registration is committed, so a failure here is logged
  //    and never rolled back; the screen already offers the pass.
  const registrationId = insertedRegistration?.id ?? null;
  await sendEventPassEmail({
    subscriber: passSubscriber,
    event,
    registrationId,
    logTag: "EVENTS_REGISTER",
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
