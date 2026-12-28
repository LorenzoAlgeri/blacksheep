import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { getSupabase } from "@/lib/supabase";
import { getClientIp, getUserAgent } from "@/lib/client-ip";
import {
  buildPassToken,
  buildPassUrlForScreen,
  resendEventPassEmail,
  sendEventPassEmail,
  type PassEvent,
  type PassSubscriber,
} from "@/lib/event-pass-email";
import { genderSchema, optionalPhoneSchema, optionalInstagramSchema } from "@/lib/validations";

/**
 * GET /api/events/register-from-email — token-based registration trigger
 * embedded in newsletter emails.
 *
 * Recipients click the {{TOKEN}}-substituted link and land here. We look
 * up the subscriber by token (must be confirmed) and the event by slug
 * (must be published). If gender or phone are missing, redirect with
 * gender_required / phone_required so the page can prompt for them. Otherwise
 * INSERT the registration with source='email_link' and email the pass.
 *
 * POST handles those submissions: it stores whatever of gender / phone /
 * instagram is still missing, then registers for the event in one flow. It
 * answers with the next missing field when something is still needed.
 *
 * Both answers also carry the signed pass token, so the page can offer the pass
 * on the spot instead of leaving people waiting for an email. The visitor holds
 * the subscriber token, which already unlocks that same pass.
 *
 * No rate limit: tokens are unguessable secrets, and the link is one-shot
 * for the recipient (idempotent via UNIQUE constraint).
 */

const QuerySchema = z.object({
  token: z.uuid(),
  event_slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .min(3)
    .max(80),
});

/**
 * Every field is optional: the page sends only what the subscriber was asked
 * for. What is still missing after the update comes back as a *_required
 * status instead of an error.
 */
const CompletionPostSchema = z.object({
  token: z.uuid(),
  event_slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .min(3)
    .max(80),
  gender: genderSchema.optional(),
  phone: optionalPhoneSchema,
  instagram: optionalInstagramSchema,
});

function redirectTo(siteUrl: string, slug: string, status: string, extra?: string): Response {
  const url = `${siteUrl}/newsletter/events/${encodeURIComponent(slug)}/registered?status=${status}${extra ?? ""}`;
  return Response.redirect(url, 303);
}

const EVENT_COLUMNS = "id, slug, title, event_date, venue, description, status";
const LOG_TAG = "REGISTER_FROM_EMAIL";

/** Insert the registration and email the pass; the pass again if already in. */
async function registerAndSendPass(
  supabase: ReturnType<typeof getSupabase>,
  event: PassEvent,
  subscriber: PassSubscriber,
  request: NextRequest,
): Promise<{ status: "ok" | "already" | "error"; registrationId: string | null }> {
  const { data: inserted, error } = await supabase
    .from("list_event_registrations")
    .insert({
      event_id: event.id,
      subscriber_id: subscriber.id,
      source: "email_link",
      ip: getClientIp(request),
      user_agent: getUserAgent(request),
      consent_version: "1.0",
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    const { registrationId } = await resendEventPassEmail({
      supabase,
      subscriber,
      event,
      logTag: LOG_TAG,
    });
    return { status: "already", registrationId };
  }

  if (error) {
    console.error(`[${LOG_TAG}] Insert error:`, error.message, error.code);
    return { status: "error", registrationId: null };
  }

  // The registration is committed: a mail failure is logged and changes nothing.
  const registrationId = inserted?.id ?? null;
  await sendEventPassEmail({ subscriber, event, registrationId, logTag: LOG_TAG });
  return { status: "ok", registrationId };
}

export async function GET(request: NextRequest) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const parsed = QuerySchema.safeParse({
    token: url.searchParams.get("token") ?? "",
    event_slug: url.searchParams.get("event_slug") ?? "",
  });

  if (!parsed.success) {
    return redirectTo(siteUrl, "unknown", "invalid");
  }

  const { token, event_slug: slug } = parsed.data;
  const supabase = getSupabase();

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, email, name, status, gender, phone")
    .eq("token", token)
    .maybeSingle();

  if (!subscriber || subscriber.status !== "confirmed") {
    return redirectTo(siteUrl, slug, "invalid");
  }

  const { data: event } = await supabase
    .from("list_events")
    .select(EVENT_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (!event || event.status !== "published") {
    return redirectTo(siteUrl, slug, "event_unavailable");
  }

  if (!subscriber.gender) {
    return redirectTo(siteUrl, slug, "gender_required", `&token=${token}&event_slug=${slug}`);
  }

  if (!subscriber.phone) {
    return redirectTo(siteUrl, slug, "phone_required", `&token=${token}&event_slug=${slug}`);
  }

  const { status, registrationId } = await registerAndSendPass(
    supabase,
    event,
    { ...subscriber, token },
    request,
  );
  if (status === "error") return redirectTo(siteUrl, slug, "invalid");

  const passToken = buildPassToken(registrationId);
  return redirectTo(
    siteUrl,
    slug,
    status,
    passToken ? `&pass=${encodeURIComponent(passToken)}` : undefined,
  );
}

export async function POST(request: NextRequest) {
  if (process.env.BLACKSHEEP_LIST_ENABLED !== "true") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida" }, { status: 400 });
  }

  const parsed = CompletionPostSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi" }, { status: 400 });
  }

  const { token, event_slug: slug, gender, phone, instagram } = parsed.data;
  const supabase = getSupabase();

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, email, name, status, gender, phone, instagram_handle")
    .eq("token", token)
    .maybeSingle();

  if (!subscriber || subscriber.status !== "confirmed") {
    return Response.json({ error: "Token non valido" }, { status: 400 });
  }

  const { data: event } = await supabase
    .from("list_events")
    .select(EVENT_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (!event || event.status !== "published") {
    return Response.json({ error: "Evento non disponibile" }, { status: 400 });
  }

  // Store only what is missing: a value already on file always wins.
  const completion: Record<string, string> = {};
  if (!subscriber.gender && gender) completion.gender = gender;
  if (!subscriber.phone && phone) completion.phone = phone;
  if (!subscriber.instagram_handle && instagram) completion.instagram_handle = instagram;

  if (Object.keys(completion).length > 0) {
    await supabase.from("subscribers").update(completion).eq("id", subscriber.id);
  }

  // Still incomplete → tell the page what to ask for next instead of registering.
  if (!subscriber.gender && !gender) {
    return Response.json({ status: "gender_required" });
  }
  if (!subscriber.phone && !phone) {
    return Response.json({ status: "phone_required" });
  }

  const { status, registrationId } = await registerAndSendPass(
    supabase,
    event,
    { ...subscriber, token },
    request,
  );
  if (status === "error") {
    return Response.json({ error: "Errore registrazione" }, { status: 500 });
  }

  return Response.json({ status, passUrl: buildPassUrlForScreen(registrationId) });
}
