import { getSupabase } from "@/lib/supabase";
import { verifyDoorToken } from "@/lib/door-token";

/**
 * What a door link opens right now. Checked on every request, not only when the
 * page loads: a link must die at its expiry even with the scanner left open.
 */

export type DoorEvent = { id: string; title: string; event_date: string };

export type DoorAccess =
  | { ok: true; event: DoorEvent; expiresAt: Date }
  | { ok: false; code: "invalid" }
  | { ok: false; code: "expired" | "closed"; eventId: string };

export async function checkDoorToken(token: string, secret: string): Promise<DoorAccess> {
  const verified = verifyDoorToken(token, secret);
  if (!verified.valid) {
    return verified.reason === "expired"
      ? { ok: false, code: "expired", eventId: verified.eventId }
      : { ok: false, code: "invalid" };
  }

  const { data, error } = await getSupabase()
    .from("list_events")
    .select("id, title, event_date, status")
    .eq("id", verified.eventId)
    .maybeSingle();

  if (error) throw new Error(`door access: ${error.message}`);
  if (!data) return { ok: false, code: "invalid" };

  const { status, ...event } = data as DoorEvent & { status: string };
  // The emergency brake: archiving the night closes all of its links at once.
  if (status === "archived") return { ok: false, code: "closed", eventId: event.id };
  return { ok: true, event, expiresAt: verified.expiresAt };
}

const REFUSAL = {
  invalid: { status: 401, error: "Link non valido." },
  expired: { status: 401, error: "Link scaduto." },
  closed: { status: 403, error: "La serata è chiusa." },
} as const;

/** For the API routes: the night this request may work on, or the refusal to send. */
export async function requireDoorAccess(
  request: Request,
): Promise<{ event: DoorEvent; secret: string } | { refusal: Response }> {
  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret) {
    console.error("[DOOR] Missing QR_SIGNING_SECRET");
    return { refusal: Response.json({ error: "Errore interno" }, { status: 500 }) };
  }

  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  try {
    const access = await checkDoorToken(token, secret);
    if (access.ok) return { event: access.event, secret };
    const { status, error } = REFUSAL[access.code];
    return { refusal: Response.json({ error, code: access.code }, { status }) };
  } catch (error) {
    console.error("[DOOR]", error instanceof Error ? error.message : error);
    return { refusal: Response.json({ error: "Errore database" }, { status: 500 }) };
  }
}
