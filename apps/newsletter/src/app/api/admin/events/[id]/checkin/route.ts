import { NextRequest } from "next/server";
import { z } from "zod/v4";
import { auth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { verifyCheckinToken } from "@/lib/qr-token";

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

const MAX_SCANS = 500;

const BodySchema = z.object({
  scans: z
    .array(
      z.object({
        token: z.string().min(1).max(200),
        scannedAt: z.iso.datetime({ offset: true }).optional(),
      }),
    )
    .min(1)
    .max(MAX_SCANS),
});

type ScanVerdict = {
  token: string;
  status: "ok" | "already" | "unknown" | "invalid";
  attendedAt?: string | null;
};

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

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Dati non validi." }, { status: 400 });
  }

  const { id: eventId } = await ctx.params;
  const { scans } = parsed.data;

  // 1. Signature check first: a forged token never reaches the database.
  const verified = scans.map((scan) => ({
    scan,
    result: verifyCheckinToken(scan.token, signingSecret),
  }));

  const registrationIds = [
    ...new Set(
      verified
        .filter((v) => v.result.valid)
        .map((v) => (v.result as { registrationId: string }).registrationId),
    ),
  ];

  const supabase = getSupabase();

  // 2. Only registrations that belong to THIS event count. A pass for another
  //    night is well-signed but not welcome here.
  const subscriberByRegistration = new Map<string, string>();
  if (registrationIds.length > 0) {
    const { data: registrations, error } = await supabase
      .from("list_event_registrations")
      .select("id, subscriber_id")
      .eq("event_id", eventId)
      .in("id", registrationIds);

    if (error) {
      console.error("[CHECKIN] Registrations error:", error.message, error.code);
      return Response.json({ error: "Errore database" }, { status: 500 });
    }

    for (const row of (registrations ?? []) as { id: string; subscriber_id: string }[]) {
      subscriberByRegistration.set(row.id, row.subscriber_id);
    }
  }

  // 3. Who is already inside — the door app may be replaying a queue.
  const subscriberIds = [...subscriberByRegistration.values()];
  const attendedAtBySubscriber = new Map<string, string>();
  if (subscriberIds.length > 0) {
    const { data: attendance } = await supabase
      .from("event_attendance")
      .select("subscriber_id, attended_at")
      .eq("event_id", eventId)
      .in("subscriber_id", subscriberIds);

    for (const row of (attendance ?? []) as { subscriber_id: string; attended_at: string }[]) {
      attendedAtBySubscriber.set(row.subscriber_id, row.attended_at);
    }
  }

  // 4. One verdict per scan, in order. A repeat inside the same batch is
  //    "already" too: the guest is in, and the first time stays the real one.
  const markedBy = (session as { user?: { email?: string } }).user?.email ?? "unknown";
  const rows: {
    event_id: string;
    subscriber_id: string;
    attended_at?: string;
    marked_by: string;
  }[] = [];
  const seenInBatch = new Set<string>();

  const results: ScanVerdict[] = verified.map(({ scan, result }) => {
    if (!result.valid) return { token: scan.token, status: "invalid" };

    const subscriberId = subscriberByRegistration.get(result.registrationId);
    if (!subscriberId) return { token: scan.token, status: "unknown" };

    const already = attendedAtBySubscriber.get(subscriberId);
    if (already) return { token: scan.token, status: "already", attendedAt: already };

    if (seenInBatch.has(subscriberId)) {
      return { token: scan.token, status: "already", attendedAt: null };
    }

    seenInBatch.add(subscriberId);
    rows.push({
      event_id: eventId,
      subscriber_id: subscriberId,
      ...(scan.scannedAt ? { attended_at: scan.scannedAt } : {}),
      marked_by: markedBy,
    });

    return { token: scan.token, status: "ok" };
  });

  if (rows.length > 0) {
    const { error } = await supabase.from("event_attendance").insert(rows);
    if (error) {
      console.error("[CHECKIN] Insert error:", error.message, error.code);
      return Response.json({ error: "Errore database" }, { status: 500 });
    }
  }

  return Response.json({ results, saved: rows.length });
}
