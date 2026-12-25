import { writeFileSync } from "node:fs";
import { type Page, test } from "@playwright/test";

const APP = process.env.SAME_APP ?? "";
const OUT = process.env.SAME_OUT ?? "same-out";

const PAGES: Record<string, string[]> = {
  blog: ["/", "/2026/zoonk-2-6", "/nothing-here"],
  brands: ["/", "/pricing", "/terms", "/docs", "/docs/claude", "/nothing-here", "/docs/nothing-here", "/pt/pricing", "/de", "/ja/docs/api"],
  main: ["/", "/pricing", "/download", "/brands", "/features", "/privacy", "/terms", "/nothing-here", "/de/pricing", "/pt/download", "/pt/pricing", "/ja", "/es/nothing-here"],
  teams: ["/", "/pricing", "/courses", "/practice", "/required", "/required/us-harassment-new-york", "/privacy", "/terms", "/docs", "/docs/claude", "/nothing-here", "/docs/nothing-here", "/pt/pricing", "/de", "/ja/docs/api"],
};

const SIZES = {
  laptop: { deviceScaleFactor: 1, viewport: { height: 900, width: 1440 } },
  phone: { deviceScaleFactor: 2, hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } },
} as const;

test.describe.configure({ mode: "parallel", retries: 0, timeout: 120_000 });

async function whole(page: Page) {
  // Every picture first, so none is missing at random. A drawing that never decodes doesn't stop the rest.
  await page.evaluate(async () => {
    const ready = (image: HTMLImageElement) => { image.loading = "eager"; return Promise.race([image.decode().catch(() => null), new Promise((done) => setTimeout(done, 8000))]); };
    await Promise.all([...document.images].map((image) => ready(image)));
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((done) => setTimeout(done, 300));
    window.scrollTo(0, 0);
    await Promise.all([...document.images].map((image) => ready(image)));
  });
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => null);
  await page.waitForTimeout(400);
}

for (const [size, device] of Object.entries(SIZES)) {
  for (const theme of ["light", "dark"] as const) {
    for (const path of PAGES[APP] ?? []) {
      if (theme === "dark" && path.split("/").length > 2 && !path.startsWith("/docs")) continue;

      test(`${size} ${theme} ${path}`, async ({ browser }) => {
        const context = await browser.newContext({ ...device, colorScheme: theme, locale: "en-US", reducedMotion: "reduce" });
        const page = await context.newPage();
        const response = await page.goto(`${process.env.E2E_BASE_URL}${path}`);
        await whole(page);
        const name = `${size}-${theme}-${path === "/" ? "home" : path.slice(1).replaceAll("/", "_")}`;
        await page.screenshot({ animations: "disabled", fullPage: true, path: `${OUT}/${name}.png` });

        const said = await page.evaluate(() => {
          const pick = (selector: string, name: string) => document.querySelector(selector)?.getAttribute(name) ?? null;
          return {
            alternates: [...document.querySelectorAll("link[rel=alternate]")].map((link) => `${link.getAttribute("hreflang") ?? link.getAttribute("type")} ${link.getAttribute("href")}`).sort(),
            canonical: pick("link[rel=canonical]", "href"),
            description: pick("meta[name=description]", "content"),
            h1: document.querySelector("h1")?.textContent,
            lang: document.documentElement.lang,
            og: [...document.querySelectorAll("meta[property^='og:'], meta[name^='twitter:']")].map((meta) => `${meta.getAttribute("property") ?? meta.getAttribute("name")}=${meta.getAttribute("content")}`).sort(),
            robots: pick("meta[name=robots]", "content"),
            text: document.body.innerText.replaceAll(/\s+/gu, " "),
            title: document.title,
            tree: [...document.body.querySelectorAll("header, nav, main, footer, h1, h2, dialog, [aria-label]")].map((element) => `${element.tagName.toLowerCase()} ${element.getAttribute("aria-label") ?? ""}`.trim()),
          };
        });

        writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ status: response?.status(), ...said }, null, 1));

        const menu = page.locator("header .st-menu-button").first();
        if (size === "phone" && theme === "light" && (await menu.isVisible().catch(() => false))) {
          await menu.click();
          await page.waitForTimeout(400);
          await page.screenshot({ animations: "disabled", path: `${OUT}/${name}-menu.png` });
        }

        await context.close();
      });
    }
  }
}
