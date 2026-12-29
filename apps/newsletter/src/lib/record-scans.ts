import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { verifyCheckinToken } from "@/lib/qr-token";
import type { ScanVerdict } from "@/lib/scan-queue";

/**
 * Drains a door phone's scan queue into event_attendance. Shared by the admin
 * scanner and the door link, which differ only in who is allowed to call it.
 */

const MAX_SCANS = 500;

export const ScansBodySchema = z.object({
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

export async function recordScans({
  supabase,
  eventId,
  scans,
  secret,
  markedBy,
}: {
  supabase: SupabaseClient;
  eventId: string;
  scans: z.infer<typeof ScansBodySchema>["scans"];
  secret: string;
  markedBy: string;
}): Promise<{ ok: true; results: ScanVerdict[]; saved: number } | { ok: false }> {
  // 1. Signature check first: a forged token never reaches the database.
  const verified = scans.map((scan) => ({
    scan,
    result: verifyCheckinToken(scan.token, secret),
  }));

  const registrationIds = [
    ...new Set(
      verified
        .filter((v) => v.result.valid)
        .map((v) => (v.result as { registrationId: string }).registrationId),
    ),
  ];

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
      return { ok: false };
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
      return { ok: false };
    }
  }

  return { ok: true, results, saved: rows.length };
}
