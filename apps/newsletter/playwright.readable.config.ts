import { defineConfig, devices } from "@playwright/test";

/**
 * Runs only the readable-pages spec, with no database: this is the one CI uses.
 *
 * The main config seeds the Supabase project named in .env.local, which can be
 * production. Here there is no global setup, and every credential is replaced
 * with a fake one (real env vars win over .env.local), so it is safe anywhere.
 */
const PORT = 3299;
const ORIGIN = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: /readable-pages\.spec\.ts$/,
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: { baseURL: ORIGIN, contextOptions: { reducedMotion: "reduce" } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: `${ORIGIN}/newsletter/porta`,
    // Never borrow a running server: it may hold real credentials.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SITE_URL: `${ORIGIN}/newsletter`,
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:9",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake",
      SUPABASE_SERVICE_ROLE_KEY: "fake",
      RESEND_API_KEY: "re_fake",
      NEXTAUTH_URL: ORIGIN,
      NEXTAUTH_SECRET: "fake-secret-for-readable-pages-only",
      QR_SIGNING_SECRET: "fake-secret-for-readable-pages-only",
      CRON_SECRET: "fake",
      VAPID_PRIVATE_KEY: "",
    },
  },
});
