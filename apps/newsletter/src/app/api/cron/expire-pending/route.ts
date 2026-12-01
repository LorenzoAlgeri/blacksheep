import { timingSafeEqual } from "crypto";
import { getSupabase } from "@/lib/supabase";
import { isExpiredPending, SUNSET_AFTER_DAYS, type SunsetCandidate } from "@/lib/sunset";

/**
 * GET /api/cron/expire-pending — daily sunset sweep.
 *
 * Marks (never deletes) subscribers still unconfirmed after SUNSET_AFTER_DAYS
 * as 'expired'. Keeping the row preserves the GDPR consent trail and lets the
 * person subscribe again later; the newsletter sender only ever targets
 * 'confirmed', and the follow-up cron only ever targets 'pending', so an
 * expired row silently drops out of both.
 */

const BATCH_LIMIT = 1000;

/**
 * The ids of an `in` list travel in the request URL (~37 characters each) and a
 * gateway refuses one that grows too long, around 8 KB. 100 ids is ~3.7 KB; the
 * guestlist route uses 200, which leaves only about 500 characters of margin.
 */
const ID_CHUNK = 100;

type PendingRow = SunsetCandidate & { id: string };

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const expected = `Bearer ${cronSecret}`;

  if (
    !cronSecret ||
    !authHeader ||
    authHeader.length !== expected.length ||
    !timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
  ) {
    console.warn("[CRON] Unauthorized access to expire-pending");
    return Response.json({ error: "Non autorizzato", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("subscribers")
    .select("id, status, created_at, subscribed_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(BATCH_LIMIT);

  if (error || !data) {
    console.error("[CRON] expire-pending fetch error:", error?.message);
    return Response.json({ error: "Errore database", code: "DB_ERROR" }, { status: 500 });
  }

  const now = new Date();
  const expiredIds = (data as PendingRow[])
    .filter((r) => isExpiredPending(r, now))
    .map((r) => r.id);

  if (expiredIds.length === 0) {
    return Response.json({ expired: 0, scanned: data.length, windowDays: SUNSET_AFTER_DAYS });
  }

  // Blocks, not one big `in`: every id lands in the request URL. A failed block
  // leaves the earlier ones committed; the job is idempotent, so the next run
  // simply picks up whatever is still pending.
  let expired = 0;
  for (let i = 0; i < expiredIds.length; i += ID_CHUNK) {
    const chunk = expiredIds.slice(i, i + ID_CHUNK);

    // The status guard keeps someone who confirms between the select above and
    // this update from being expired; .select() returns only the rows that were
    // really changed, which is what gets counted.
    const { data: updated, error: updateError } = await supabase
      .from("subscribers")
      .update({ status: "expired" })
      .in("id", chunk)
      .eq("status", "pending")
      .select("id");

    if (updateError) {
      console.error("[CRON] expire-pending update error:", updateError.message);
      return Response.json({ error: "Errore database", code: "DB_ERROR" }, { status: 500 });
    }

    expired += updated?.length ?? 0;
  }

  console.info(`[CRON] expire-pending: ${expired} iscritti marcati 'expired'`);

  return Response.json({
    expired,
    scanned: data.length,
    windowDays: SUNSET_AFTER_DAYS,
  });
}
