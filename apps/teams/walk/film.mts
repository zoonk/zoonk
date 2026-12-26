// film.mts: two short films for the pull request, from the same build and data as the walk.
//  owner.webm (laptop): gives a course to two teams and sees who finished. phone.webm: a colleague takes a lesson, wrong once.
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Page, chromium } from "@playwright/test";

const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const { facts } = world;
const out = resolve(import.meta.dirname, "../../../walk-out/film");
await mkdir(out, { recursive: true });
const F = "/c/finch-home";
const browser = await chromium.launch();
const LAPTOP = { viewport: { height: 810, width: 1296 } }, PHONE = { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } };

async function film(name: string, who: string, view: { viewport: { height: number; width: number } }, first: string, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ ...view, baseURL: world.base });
  await context.addCookies(world.cookies[who]);
  // A soft ring where somebody presses, drawn by the page itself.
  await context.addInitScript(() => addEventListener("pointerdown", (e) => {
    const ring = document.createElement("div"); ring.style.cssText = `position:fixed;left:${e.clientX - 18}px;top:${e.clientY - 18}px;width:36px;height:36px;border-radius:50%;background:rgba(74,144,226,.35);border:2px solid rgba(74,144,226,.9);z-index:2147483647;pointer-events:none`;
    document.documentElement.append(ring); ring.animate([{ opacity: 1, transform: "scale(.5)" }, { opacity: 0, transform: "scale(1.5)" }], { duration: 650, easing: "ease-out" }).finished.then(() => ring.remove());
  }, true));
  const page = await context.newPage(); page.setDefaultTimeout(9000);
  // Seen once before, so the film shows the app and not the first load of a server that just started.
  await page.goto(first, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  await page.screencast.start({ path: join(out, `${name}.webm`), size: view.viewport });
  try { await page.waitForTimeout(1300); await run(page); await page.waitForTimeout(1800); }
  catch (error) { console.log(`::warning::${name}: ${String(error).replaceAll(/\u001b\[[\d;]*m/g, "").slice(0, 600)}`); await page.screenshot({ path: join(out, `${name}-failed.png`) }); }
  await page.screencast.stop(); await context.close(); console.log(`${name} recorded`);
}
const b = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
const l = (page: Page, name: string | RegExp) => page.getByRole("link", { name }).first();
const rest = (page: Page, ms = 1000) => page.waitForTimeout(ms);

await film("owner", "maya", LAPTOP, F, async (page) => {
  await l(page, "Courses").click(); await rest(page, 1300);
  await l(page, /Safe lifting/u).click(); await rest(page, 1500);
  await b(page, /^Give( it to…)?$/u).click(); await rest(page, 1100);
  const sheet = page.getByRole("dialog");
  for (const team of ["Shops", "Support"]) { await sheet.getByText(team, { exact: true }).first().click(); await rest(page, 650); }
  await sheet.getByText("This week", { exact: true }).first().click(); await rest(page, 900);
  await b(page, /^Give it/u).click(); await rest(page, 1900);
  await page.mouse.wheel(0, 260); await rest(page, 1600);
});

await film("phone", "nina", PHONE, F, async (page) => {
  /** Presses what the screen on top asks for, by its name. */
  const forward = async () => {
    const dialog = page.getByRole("dialog"), on = (await dialog.count()) ? dialog.last() : page.locator("body");
    const button = on.getByRole("button", { name: /^(Continue|Check|Got it|Finish|Done|Next lesson)$/u }).or(on.getByRole("link", { name: /^(Continue|Done|Next lesson)$/u })).last();
    if (!(await button.isVisible().catch(() => false))) return false;
    await button.click({ timeout: 4000 }); return true;
  };
  await page.locator("main").getByRole("link", { name: /^(Start|Continue)$/u }).or(page.locator("main").getByRole("button", { name: /^(Start|Continue)$/u })).first().click(); await rest(page, 2200);
  for (let screen = 0; screen < 12; screen += 1) {
    const radios = page.getByRole("radio"), many = await radios.count();
    if (many > 0 && (await radios.first().isEnabled().catch(() => false)) && !(await page.getByRole("radio", { checked: true }).count())) {
      // The last question is missed once, then right when it comes back.
      const right = page.getByRole("radio", { name: /second person|feet first/iu }), isBack = (await page.getByText("Again", { exact: true }).count()) > 0;
      const misses = !isBack && (await page.getByRole("radio", { name: /feet first/iu }).count()) > 0;
      await (misses ? page.getByRole("radio", { name: /waist/iu }) : (await right.count()) ? right : radios).first().click(); await rest(page, 1000);
    }
    const before = page.url();
    if (!(await forward())) break;
    await rest(page, 1900);
    if (/\/learn\//u.test(before) && !/\/learn\//u.test(page.url())) break;
  }
});
await browser.close();
