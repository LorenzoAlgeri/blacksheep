import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

/**
 * Admin gate for the Next 16 Proxy layer.
 *
 * [SEC-004] The previous implementation only checked the *presence* of the
 * NextAuth session cookie. Setting `__Secure-authjs.session-token=garbage`
 * was enough to pass the proxy — defence-in-depth was relying entirely on
 * the (dashboard) layout's own `await auth()` call. If a future admin page
 * landed outside that layout, it would be exposed.
 *
 * The NextAuth v5 idiomatic pattern wraps the proxy handler with `auth(...)`,
 * which decodes and verifies the JWT signature using AUTH_SECRET before
 * exposing it as `req.auth`. A spoofed or expired token now hits the redirect
 * here, not just at the layout boundary.
 *
 * When NEXTAUTH_URL is set, next-auth rebuilds the request and drops the Next
 * config, so `nextUrl.pathname` keeps the "/newsletter" prefix and `clone()`
 * knows no basePath. Handle both shapes: matching on "/admin" alone let every
 * visitor through.
 */
const BASE_PATH = "/newsletter";

export const proxy = auth((req) => {
  const raw = req.nextUrl.pathname;
  const pathname = raw.startsWith(`${BASE_PATH}/`) ? raw.slice(BASE_PATH.length) : raw;

  // /admin/login is the only admin path reachable while unauthenticated.
  if (!pathname.startsWith("/admin") || pathname.startsWith("/admin/login")) {
    return NextResponse.next();
  }

  if (!req.auth) {
    const loginUrl = new URL(`${BASE_PATH}/admin/login`, req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", `${BASE_PATH}${pathname}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*"],
};
