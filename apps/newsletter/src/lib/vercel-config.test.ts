import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import nextConfig from "../../next.config";

type VercelConfig = {
  crons?: { path: string; schedule: string }[];
  rewrites?: { source: string; destination: string }[];
  regions?: string[];
};

const vercelConfig = JSON.parse(
  readFileSync(resolve(__dirname, "../../vercel.json"), "utf8"),
) as VercelConfig;

const basePath = nextConfig.basePath ?? "";

describe("vercel.json", () => {
  it("makes every cron path reach a real route, which only exists under basePath", () => {
    // Vercel calls a cron at the path written in vercel.json, with no knowledge of
    // the Next.js basePath. "/api/cron/x" answers 404 on this app (the routes live
    // at "/newsletter/api/cron/x"), so every job failed without a trace until a
    // rewrite or a prefixed path covered it.
    const crons = vercelConfig.crons ?? [];
    expect(crons.length).toBeGreaterThan(0);

    for (const { path } of crons) {
      const prefixed = path.startsWith(`${basePath}/`);
      const rewritten = (vercelConfig.rewrites ?? []).some((rule) => {
        const prefix = rule.source.replace(/:path\*$/, "");
        return path.startsWith(prefix) && rule.destination.startsWith(`${basePath}/`);
      });
      expect(prefixed || rewritten, `cron ${path} would answer 404`).toBe(true);
    }
  });

  it("declares the three jobs the product relies on", () => {
    // send-scheduled was taken out for a few hours (2026-10-06) so the first run
    // would not mail a months-old newsletter left in the queue. Dropping any job
    // again has to be a deliberate edit of this list, not a silent one.
    const paths = (vercelConfig.crons ?? []).map((c) => c.path).sort();

    expect(paths).toEqual([
      "/api/cron/expire-pending",
      "/api/cron/send-followups",
      "/api/cron/send-scheduled",
    ]);
  });

  it("runs the functions next to the database (Supabase eu-west-1, Dublin)", () => {
    // Functions default to iad1 (Washington): every query crossed the Atlantic,
    // +0.1-0.5 s each, several per request. Necessary but NOT sufficient: on this
    // project the file alone left the functions at iad1 (checked 2026-10-06), so
    // scripts/deploy-prod.ps1 also passes --regions dub1.
    expect(vercelConfig.regions).toEqual(["dub1"]);
  });
});
