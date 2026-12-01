import { describe, it, expect } from "vitest";

// Reads the live next.config.ts, like security-headers.test.ts, so the
// assertions track the source of truth.
import nextConfig from "../../next.config";

describe("redirects — next.config.ts", () => {
  it("sends the bare domain to the app, which only exists under basePath", async () => {
    const rules = (await nextConfig.redirects?.()) ?? [];
    const root = rules.find((r) => r.source === "/");
    if (!root) throw new Error("Root redirect missing");

    // Without basePath:false Next prefixes both ends, so "/" would match
    // "/newsletter" and send it to "/newsletter/newsletter".
    expect(root.basePath).toBe(false);
    expect(root.destination).toBe(nextConfig.basePath);
    // Temporary (307): a permanent redirect is cached by browsers for good.
    expect(root.permanent).toBe(false);
  });
});
