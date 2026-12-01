import { test, expect } from "@playwright/test";

/**
 * Visual proof of the product signature (docs/design/2026-11-30-firma).
 * Opt-in: runs only with FIRMA_SCREENS=1, so the normal e2e suite is untouched.
 *
 *   FIRMA_SCREENS=1 npx playwright test e2e/firma-screens.spec.ts --project=chromium-desktop
 *
 * The worktree has no database: the landing renders its empty state
 * ("00 / prossima uscita" with the sleeping sheep); the admin components are
 * shown with fake data on the dev-only /newsletter/dev/firma page.
 * No real e-mail, push, or database write can happen from here.
 */
test.skip(process.env.FIRMA_SCREENS !== "1", "visual proof, opt-in only");

const OUT = "../../docs/design/2026-11-30-firma/prove";
const WIDTHS = [390, 1280] as const;

// Real motion for the proof (the suite default is reduced motion).
test.use({ contextOptions: { reducedMotion: "no-preference" } });

for (const width of WIDTHS) {
  test.describe(`firma @${width}px`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test("vetrina dei componenti", async ({ page }) => {
      await page.goto("/newsletter/dev/firma");
      await expect(page.getByRole("heading", { name: "FIRMA DI PRODOTTO" })).toBeVisible();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/vetrina-${width}.png`, fullPage: true });

      // F2 + F3 + F9: hold to send, the plane, the island (demo only, no API).
      const hold = page.getByRole("button", { name: /INVIA NEWSLETTER/ });
      await hold.scrollIntoViewIfNeeded();
      const box = await hold.boundingBox();
      if (box) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${OUT}/tieni-premuto-${width}.png` });
        await page.waitForTimeout(700);
        await page.mouse.up();
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${OUT}/aereo-isola-toast-${width}.png` });
      }

      // F5: the seal at the door.
      await page.getByRole("button", { name: "ok", exact: true }).click();
      await page.waitForTimeout(400);
      await page.locator("#door").screenshot({ path: `${OUT}/porta-sigillo-${width}.png` });
      await page.getByRole("button", { name: /Pronti per la porta/ }).click();
      await page.waitForTimeout(300);
      await page.locator("#door").screenshot({ path: `${OUT}/porta-checklist-${width}.png` });
    });

    test("landing con lista eventi", async ({ page }) => {
      await page.goto("/newsletter");
      await page.waitForTimeout(4500); // mascot intro (3.33 s) and hero entrance are untouched
      await page.screenshot({ path: `${OUT}/landing-${width}.png`, fullPage: true });
    });

    test("login admin", async ({ page }) => {
      await page.goto("/newsletter/admin/login");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/login-${width}.png` });
    });

    test("pagina 404", async ({ page }) => {
      await page.goto("/newsletter/pagina-che-non-esiste");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/404-${width}.png`, fullPage: true });
    });
  });
}
