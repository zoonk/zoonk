import { expect, test } from "@zoonk/e2e/fixtures";
import { openShop } from "./_test-utils/shop";

const SIZES = { laptop: { height: 900, width: 1440 }, phone: { height: 844, width: 390 } };

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`public prices ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const [name, path] of [["pricing-en", "/pricing"], ["pricing-pt", "/pt/pricing"], ["practice-en", "/practice"], ["practice-pt", "/pt/practice"]] as const) {
      const answer = await page.goto(path);
      await page.waitForLoadState("networkidle").catch(() => null);
      await page.screenshot({ fullPage: true, path: `test-results/pictures/${size}-${name}-${answer?.status()}.png` });
      const words = await page.locator("main").innerText().catch(() => "");
      console.log("WORDS", size, name, page.url(), JSON.stringify(words.split("\n").filter((line) => /[$€£]\s?\d|R\$/u.test(line)).slice(0, 40)));
    }
    expect("pictures taken").toBe("so the artifact is kept");
  });

  test(`in the app ${size}`, async ({ baseURL, browser, context, page }) => {
    await page.setViewportSize(viewport);
    const { company } = await openShop({ baseURL, lead: context, worker: await browser.newContext() });
    for (const [name, path] of [["practice", `/c/${company}/practice`], ["make", `/c/${company}/practice/make`], ["settings", `/c/${company}/settings`]] as const) {
      const answer = await page.goto(path);
      await page.waitForLoadState("networkidle").catch(() => null);
      await page.screenshot({ fullPage: true, path: `test-results/pictures/${size}-app-${name}-${answer?.status()}.png` });
      const words = await page.locator("main").innerText().catch(() => "");
      console.log("WORDS", size, name, page.url(), JSON.stringify(words.split("\n").filter((line) => /[$€£]\s?\d/u.test(line)).slice(0, 20)));
    }
    expect("pictures taken").toBe("so the artifact is kept");
  });
}
