import { NextRequest } from "next/server";
import { getClientIp } from "@/lib/client-ip";
import { requireDoorAccess } from "@/lib/door-access";
import { isAllowedOrigin } from "@/lib/origin-check";
import { rateLimitDoorCheckin } from "@/lib/rate-limit";
import { ScansBodySchema, recordScans } from "@/lib/record-scans";
import { getSupabase } from "@/lib/supabase";

/**
 * POST /api/door/checkin — the admin check-in endpoint, for the door link.
 * Same rules and same verdicts; the night comes from the link.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!rateLimitDoorCheckin(getClientIp(request))) {
    return Response.json({ error: "Troppi tentativi. Riprova tra poco." }, { status: 429 });
  }

  const access = await requireDoorAccess(request);
  if ("refusal" in access) return access.refusal;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Richiesta non valida." }, { status: 400 });
  }
  const parsed = ScansBodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  const outcome = await recordScans({
    supabase: getSupabase(),
    eventId: access.event.id,
    scans: parsed.data.scans,
    secret: access.secret,
    markedBy: "porta",
  });
  if (!outcome.ok) return Response.json({ error: "Errore database" }, { status: 500 });

  return Response.json({ results: outcome.results, saved: outcome.saved });
}
