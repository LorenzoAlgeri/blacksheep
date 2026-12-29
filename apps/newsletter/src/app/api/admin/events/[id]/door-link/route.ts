import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { auth } from "@/lib/auth";
import { doorLinkExpiry, nightEnd } from "@/lib/door-time";
import { signDoorToken } from "@/lib/door-token";
import { getSupabase } from "@/lib/supabase";

/**
 * POST /api/admin/events/[id]/door-link — a scanner link for whoever is at the
 * door, so they never need the admin password. Nothing is stored: the night and
 * the expiry are signed into the link itself.
 */

interface RouteContext {
  params: Promise<{ id: string }>;
}

const BodySchema = z.object({ endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });

export async function POST(request: NextRequest, ctx: RouteContext) {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Non autorizzato" }, { status: 401 });
  }

  const secret = process.env.QR_SIGNING_SECRET;
  if (!secret) {
    console.error("[DOOR_LINK] Missing QR_SIGNING_SECRET");
    return Response.json({ error: "Errore interno" }, { status: 500 });
  }

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "Scrivi l'ora di fine serata, per esempio 05:00." },
      { status: 400 },
    );
  }

  const { id } = await ctx.params;
  const { data: event, error } = await getSupabase()
    .from("list_events")
    .select("id, event_date, status")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[DOOR_LINK] Event error:", error.message);
    return Response.json({ error: "Errore database" }, { status: 500 });
  }
  if (!event) return Response.json({ error: "Evento non trovato" }, { status: 404 });
  if (event.status === "archived") {
    return Response.json(
      { error: "La serata è archiviata: il link per la porta non funzionerebbe." },
      { status: 409 },
    );
  }

  const expiresAt = doorLinkExpiry(nightEnd(event.event_date, parsed.data.endTime));
  if (expiresAt.getTime() <= Date.now()) {
    return Response.json({ error: "Questa serata è già finita." }, { status: 409 });
  }

  // The site URL already ends with /newsletter in production, not elsewhere.
  // Not www: that site forbids the camera on every page it serves.
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000")
    .replace(/\/+$/, "")
    .replace(/\/newsletter$/, "");
  const token = signDoorToken({ eventId: event.id, expiresAt }, secret);

  return Response.json(
    { url: `${site}/newsletter/porta#${token}`, expiresAt: expiresAt.toISOString() },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
