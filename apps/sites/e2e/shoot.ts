// Shared by the signed-in pictures: whole pages on a phone and a laptop, light and dark, with what they say beside each.
import { mkdirSync, writeFileSync } from "node:fs";
import { type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

const OUT = process.env.SAME_OUT ?? "same-out";
mkdirSync(OUT, { recursive: true });
const SIZES = {
  laptop: { deviceScaleFactor: 1, viewport: { height: 900, width: 1440 } },
  phone: { deviceScaleFactor: 2, hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } },
} as const;

/** What a test makes up each time: ids, tags and the names of addresses. */
const plain = (text: string) => text.replaceAll(/[\da-f]{8}-[\da-f-]{27}/gu, "<id>").replaceAll(/[a-z-]+-[\da-z]{6,}\.zoonk\.app/gu, "<host>").replaceAll(/\s+/gu, " ");

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => null);
  await page.evaluate(async () => { await Promise.all([...document.images].map((image) => { image.loading = "eager"; return Promise.race([image.decode().catch(() => null), new Promise((done) => setTimeout(done, 4000))]); })); });
  await page.waitForTimeout(800);
}

export async function shoot({ browser, options, name, open }: { browser: Browser; name: string; open: (page: Page) => Promise<number | undefined>; options: BrowserContextOptions }) {
  for (const [size, device] of Object.entries(SIZES)) {
    for (const theme of ["light", "dark"] as const) {
      const context = await browser.newContext({ ...options, ...device, colorScheme: theme, locale: "en-US", reducedMotion: "reduce", timezoneId: "UTC" });
      const page = await context.newPage();
      const status = await open(page);
      await settle(page);
      await page.screenshot({ animations: "disabled", fullPage: true, path: `${OUT}/${size}-${theme}-${name}.png` });
      const said = await page.evaluate(() => ({ h1: document.querySelector("h1")?.textContent, text: document.body.innerText, title: document.title }));
      writeFileSync(`${OUT}/${size}-${theme}-${name}.json`, JSON.stringify({ status, h1: said.h1, text: plain(said.text), title: plain(said.title) }, null, 1));
      await context.close();
    }
  }
}
