import type { NextConfig } from "next";

const basePath = "/newsletter";
const isDev = process.env.NODE_ENV !== "production";

// [SEC-005] Defence-in-depth CSP. We can't drop 'unsafe-inline' from
// script-src without nonces (Next 16 still emits a few inline bootstraps),
// so we lock down the surrounding directives so an XSS that does land
// can't be weaponised into framing, base-tag rewriting, exfil, or plugin
// abuse.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Permissions-Policy: explicitly deny powerful APIs the app does not use,
// so a future XSS or sandbox escape can't silently turn them on.
// The one exception is camera=(self): the door scanner reads QR codes with
// getUserMedia. "camera=()" would block it even for our own page on
// Chrome/Edge/Samsung/Android WebView (Safari iOS ignores the directive).
const permissionsPolicy = [
  "accelerometer=()",
  "ambient-light-sensor=()",
  "autoplay=()",
  "camera=(self)",
  "display-capture=()",
  "encrypted-media=()",
  "fullscreen=(self)",
  "geolocation=()",
  "gyroscope=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "payment=()",
  "picture-in-picture=()",
  "publickey-credentials-get=()",
  "screen-wake-lock=()",
  "sync-xhr=()",
  "usb=()",
  "xr-spatial-tracking=()",
].join(", ");

const nextConfig: NextConfig = {
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  output: "standalone",
  poweredByHeader: false,
  async redirects() {
    return [
      {
        // The app only exists under basePath, so the bare domain would 404.
        // basePath:false stops Next from prefixing source and destination.
        source: "/",
        destination: basePath,
        permanent: false,
        basePath: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          { key: "Content-Security-Policy", value: csp },
          { key: "Permissions-Policy", value: permissionsPolicy },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default nextConfig;
