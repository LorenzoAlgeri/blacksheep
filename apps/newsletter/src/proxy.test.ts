// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ session: null as unknown }));

// Like next-auth's wrapper: it hands our callback a request with `auth` attached.
vi.mock("@/lib/auth", () => ({
  auth: (handler: (req: unknown) => Response) => (req: object) =>
    handler(Object.assign(req, { auth: state.session })),
}));

import { proxy } from "./proxy";

const ORIGIN = "https://newsletter.example.com";
const call = (req: NextRequest) => (proxy as unknown as (r: NextRequest) => Response)(req);

/** next-auth rebuilds the request when NEXTAUTH_URL is set and drops nextConfig. */
const rebuilt = (path: string) => new NextRequest(`${ORIGIN}${path}`);
const native = (path: string) =>
  new NextRequest(`${ORIGIN}${path}`, { nextConfig: { basePath: "/newsletter" } });

describe("admin proxy", () => {
  for (const [name, make] of [
    ["request rebuilt by next-auth", rebuilt],
    ["request with basePath", native],
  ] as const) {
    describe(name, () => {
      it("sends a visitor without a session to the login page", () => {
        state.session = null;
        const res = call(make("/newsletter/admin/events/abc"));
        expect(res.status).toBe(307);
        const location = new URL(res.headers.get("location")!);
        expect(location.pathname).toBe("/newsletter/admin/login");
        expect(location.searchParams.get("callbackUrl")).toBe("/newsletter/admin/events/abc");
      });

      it("gates the admin home too", () => {
        state.session = null;
        expect(call(make("/newsletter/admin")).status).toBe(307);
      });

      it("leaves the login page reachable, without a redirect loop", () => {
        state.session = null;
        expect(call(make("/newsletter/admin/login")).headers.get("location")).toBeNull();
      });

      it("lets a signed-in admin through", () => {
        state.session = { user: { email: "admin@example.com" } };
        expect(call(make("/newsletter/admin/events")).headers.get("location")).toBeNull();
      });
    });
  }
});
