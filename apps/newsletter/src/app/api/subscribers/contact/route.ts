import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { getSupabase } from "@/lib/supabase";
import { optionalPhoneSchema, optionalInstagramSchema } from "@/lib/validations";
import { rateLimitContactUpdate } from "@/lib/rate-limit";
import { isAllowedOrigin } from "@/lib/origin-check";
import { getClientIp } from "@/lib/client-ip";

/**
 * POST /api/subscribers/contact — a confirmed subscriber fills in (or fixes)
 * their phone and Instagram handle.
 *
 * Used by the "complete your profile" step right after double opt-in: that is
 * the moment with the highest willingness to give a number, because the person
 * has just clicked to be here. Authorised by the same unguessable subscriber
 * token as confirm/unsubscribe — no account, no password.
 *
 * Unlike the signup routes this one OVERWRITES: the person is correcting their
 * own data, so what they type now wins over what is on file.
 */

const BodySchema = z.object({
  token: z.uuid(),
  phone: optionalPhoneSchema,
  instagram: optionalInstagramSchema,
  website: z.string().optional(), // honeypot
});

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(request);
  if (!rateLimitContactUpdate(ip)) {
    return Response.json({ error: "Troppi tentativi. Riprova tra un minuto." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  // Honeypot: answer as if it worked, write nothing.
  if (parsed.data.website) {
    return Response.json({ success: true });
  }

  const { token, phone, instagram } = parsed.data;
  if (!phone && !instagram) {
    return Response.json({ error: "Inserisci almeno un contatto." }, { status: 400 });
  }

  const supabase = getSupabase();

  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, status")
    .eq("token", token)
    .maybeSingle();

  if (!subscriber || subscriber.status !== "confirmed") {
    return Response.json({ error: "Link non valido." }, { status: 404 });
  }

  const update: Record<string, string> = {};
  if (phone) update.phone = phone;
  if (instagram) update.instagram_handle = instagram;

  const { error } = await supabase.from("subscribers").update(update).eq("id", subscriber.id);

  if (error) {
    console.error("[CONTACT_UPDATE] Supabase error:", error.message, error.code);
    return Response.json({ error: "Errore interno. Riprova." }, { status: 500 });
  }

  return Response.json({ success: true });
}
