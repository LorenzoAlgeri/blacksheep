import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { ScansBodySchema, recordScans } from "@/lib/record-scans";

/**
 * POST /api/admin/events/[id]/checkin — drains the door app's scan queue.
 *
 * The phone at the door decides locally and keeps a queue; this endpoint is the
 * authority. Every token is re-verified here, because the door app cannot check
 * a signature without the secret, and every scan carries the time it happened —
 * a queue that syncs at 3am must not rewrite midnight arrivals.
 *
 * One verdict per scan, in the order received, so the door app can reconcile
 * its local state row by row.
 */

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const signingSecret = process.env.QR_SIGNING_SECRET;
  if (!signingSecret) {
    console.error("[CHECKIN] Missing QR_SIGNING_SECRET");
    return Response.json({ error: "Errore interno" }, { status: 500 });
  }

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

  const { id: eventId } = await ctx.params;

  const outcome = await recordScans({
    supabase: getSupabase(),
    eventId,
    scans: parsed.data.scans,
    secret: signingSecret,
    markedBy: (session as { user?: { email?: string } }).user?.email ?? "unknown",
  });
  if (!outcome.ok) return Response.json({ error: "Errore database" }, { status: 500 });

  return Response.json({ results: outcome.results, saved: outcome.saved });
}
