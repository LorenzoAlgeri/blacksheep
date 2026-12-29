import { expect, test } from "@playwright/test";

/**
 * The site background is a fixed layer. A page that forgets to sit above it
 * still has all its text in the DOM, so every other kind of test passes while
 * people see a black screen: it happened to the unsubscribe page. This looks at
 * the pixels instead.
 */
const PAGES = [
  ["/newsletter/unsubscribe", "DISISCRITTO"],
  ["/newsletter/pagina-che-non-esiste", "404"],
  ["/newsletter/porta", "LINK NON VALIDO"],
] as const;

for (const [path, title] of PAGES) {
  test(`${path} can be read`, async ({ page }) => {
    await page.goto(path);
    const heading = page.getByRole("heading", { name: title });
    await expect(heading).toBeVisible();

    const picture = (await heading.screenshot()).toString("base64");
    const brightest = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data: rgba } = context.getImageData(0, 0, image.width, image.height);
      let max = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        max = Math.max(max, Math.min(rgba[i], rgba[i + 1], rgba[i + 2]));
      }
      return max;
    }, picture);

    // The titles are cream on near-black: full strength is about 243.
    expect(brightest).toBeGreaterThan(200);
  });
}
