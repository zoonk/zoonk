import { chromium } from "@playwright/test";
import { openScreen } from "./still-capture.mts";
const [locale, theme, ...screens] = process.argv.slice(2);
const browser = await chromium.launch();
await Promise.all(screens.map(async (screen) => {
  try {
    const { context, page, screenshot } = await openScreen({ base: "http://127.0.0.1:5199", browser, locale, scale: 2, screen, size: { height: 780, width: 360 }, theme: theme as "light" });
    await (await import("node:fs/promises")).writeFile(`/tmp/laneJ/${screen}-${locale}-${theme}.png`, await screenshot());
    await context.close();
  } catch (e) { console.log(screen, String(e).slice(0, 600)); }
}));
await browser.close();
