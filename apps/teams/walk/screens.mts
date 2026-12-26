// screens.mts <phone|laptop> <part>/<parts>: every screen of world.json on one size, in light and dark, judged by
// `verify:pages`' own measuring plus three things it doesn't read: headings, covered controls and missing words.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { readTypeScale } from "../../../scripts/verify/craft-scale.mts";
import { cumulativeLayoutShift } from "../../../scripts/verify/checks.mts";
import { measureLoad, slug, warmUp } from "../../../scripts/verify/measure.mts";
import { findServerPid } from "../../../scripts/verify/server-process.mts";
import { VIEWPORTS } from "../../../scripts/verify/viewports.mts";

const root = resolve(import.meta.dirname, "../../..");
const [size = "phone", share = "1/1", only = ""] = process.argv.slice(2);
const viewport = size === "laptop" ? "laptop" : "phone";
const [part = 1, parts = 1] = share.split("/").map(Number);
const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const language = process.env.WALK_LANGUAGE ?? "en";
const out = join(root, "walk-out", viewport);
const CONTRAST = new Set(["site-home", "today-runs", "today-learns", "today-new-company", "courses-runs", "course", "lesson", "people", "person", "practice-run", "practice-ended", "required", "requirement", "results", "settings-billing"]);
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ args: ["--disable-partial-raster"] });
const target = { actions: new Map<string, string>(), app: "teams", baseUrl: world.base, browser, out: join(out, "raw"), serverPid: findServerPid(new URL(world.base)), shortcuts: null, throttle: false, typeScale: readTypeScale(root) };

/** Sent to the page whole, so everything it uses is inside. */
function readRest() {
  const seen = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(e).clipPath !== "inset(50%)"; };
  const name = (e: Element) => (e.getAttribute("aria-label") ?? e.textContent ?? "").replaceAll(/\s+/g, " ").trim().slice(0, 50);
  const headings = [...document.querySelectorAll("h1")].filter((e) => e.checkVisibility()).map(name);
  const covered: string[] = [];
  for (const e of document.querySelectorAll<HTMLElement>("a[href], button, input, textarea, [role=switch], [role=tab]")) {
    if (!seen(e) || e.closest("[inert], [aria-hidden=true]") || getComputedStyle(e).pointerEvents === "none") continue;
    e.scrollIntoView({ block: "center", inline: "nearest" });
    const b = e.getBoundingClientRect();
    const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (top && !e.contains(top) && !top.contains(e) && !(e.id && top.closest(`label[for="${CSS.escape(e.id)}"]`)) && !e.closest("label")?.contains(top)) covered.push(`"${name(e)}" under ${top.tagName.toLowerCase()}${(top as HTMLElement).dataset?.slot ? `[${(top as HTMLElement).dataset.slot}]` : ""} "${name(top)}"`);
  }
  scrollTo(0, 0);
  const empty = [...document.querySelectorAll<HTMLElement>("button, a[href], h1, h2, input, textarea, select")].filter((e) => seen(e) && !name(e) && !e.getAttribute("aria-labelledby") && !e.getAttribute("title") && !e.getAttribute("placeholder") && !e.querySelector("img[alt]:not([alt='']), [aria-label], .sr-only") && !(e as HTMLInputElement).labels?.length).map((e) => `${e.tagName.toLowerCase()}${e.dataset.slot ? `[${e.dataset.slot}]` : ""}`);
  // Long words in other languages: a word broken in the middle, a title squeezed by the value beside it, a menu whose words don't fit.
  const tight: string[] = [];
  const linesOf = (r: Range) => new Set([...r.getClientRects()].filter((b) => b.width > 0.5).map((b) => Math.round(b.top))).size;
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode as Text; const e = node.parentElement;
    if (!e || !seen(e) || e.closest("[aria-hidden=true], [inert], script, style, svg, pre, code") || getComputedStyle(e).hyphens === "auto") continue;
    for (const m of node.data.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
      if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(m[0])) continue;
      const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
      if (linesOf(r) > 1) tight.push(`"${m[0]}" breaks in the middle, in "${name(e)}"`);
    }
  }
  for (const e of document.querySelectorAll<HTMLElement>("[data-slot=list-row-title]")) {
    const row = e.closest<HTMLElement>("[data-slot=list-row], a, button, li, div"); if (!seen(e) || !row) continue;
    const r = document.createRange(); r.selectNodeContents(e);
    if (linesOf(r) > 2 && e.getBoundingClientRect().width < row.getBoundingClientRect().width * 0.5) tight.push(`"${name(e)}" is squeezed into ${linesOf(r)} lines beside ${Math.round(row.getBoundingClientRect().width - e.getBoundingClientRect().width)} px of other things`);
  }
  for (const e of document.querySelectorAll<HTMLSelectElement>("select")) {
    const css = getComputedStyle(e); if (!seen(e) || css.textIndent !== "0px") continue; const pen = document.createElement("canvas").getContext("2d")!; pen.font = css.font;
    const words = e.selectedOptions[0]?.textContent?.trim() ?? ""; const over = pen.measureText(words).width - (e.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    if (over > 4) tight.push(`the menu "${words}" is cut by ${Math.round(over)} px`);
  }
  return { covered: [...new Set(covered)].slice(0, 8), empty, headings, lang: document.documentElement.lang, tight: [...new Set(tight)].slice(0, 12), title: document.title };
}

async function readMore(page: Page, screen: any) {
  const words: string[] = [];
  page.on("console", (message) => { if (/MISSING_MESSAGE|IntlError/u.test(message.text())) words.push(message.text().slice(0, 160)); });
  const response = await page.goto(new URL(address(screen), world.base).toString(), { waitUntil: "load", timeout: 40_000 });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => null);
  const rest = await page.evaluate(readRest);
  if (CONTRAST.has(screen.name)) { await page.emulateMedia({ contrast: "more" }); await page.screenshot({ animations: "disabled", fullPage: true, path: join(out, `${screen.name}-contrast.png`) }); }
  if (screen.press) {
    for (const words of screen.press) await page.locator("button:visible, a:visible, [role=menuitem]:visible").filter({ hasText: words }).last().click({ timeout: 8000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ animations: "disabled", path: join(out, `${screen.name}-pressed.png`) });
  }
  if (screen.name === "leaving") { await page.emulateMedia({ media: "print" }); await page.screenshot({ fullPage: true, path: join(out, `${screen.name}-print.png`) }); }
  return { ...rest, landed: new URL(page.url()).pathname, status: response?.status() ?? null, words };
}

const address = ({ path }: { path: string }) => (language === "en" ? path : `/${language}${path === "/" ? "" : path}`);
const mine = world.screens.filter(({ name }: { name: string }) => !only || only.split(",").includes(name)).filter((_: unknown, index: number) => index % parts === part - 1);
const results: object[] = [];
const { rename } = await import("node:fs/promises");

for (const screen of mine) {
  const path = address(screen);
  const storageState = screen.who ? { cookies: world.cookies[screen.who], origins: [] } : undefined;
  try {
    await warmUp({ ...target, storageState } as never, path).catch(() => null);
    const load = await measureLoad({ ...target, storageState } as never, { path, schemes: ["light", "dark"], viewport });
    for (const shot of load.screenshots) await rename(shot, join(out, `${screen.name}-${shot.includes("-dark") ? "dark" : "light"}.png`)).catch(() => null);
    const context = await browser.newContext({ ...VIEWPORTS[viewport], deviceScaleFactor: 1, storageState } as never);
    const more = await readMore(await context.newPage(), screen);
    await context.close();
    const { blockingMs, bytes, contentMs, fcpMs, findings, lcpMs, overflow, readable, serverCpuMs, ttfbMs } = load;
    results.push({ ...screen, address: path, viewport, more, ms: { blocking: blockingMs, content: contentMs, cpu: serverCpuMs, fcp: fcpMs, lcp: lcpMs, ttfb: ttfbMs }, kb: Math.round(bytes.total / 1024), cls: cumulativeLayoutShift(load.shifts), overflow: overflow.scrollWidth - overflow.viewportWidth, findings, widths: load.widths, text: readable.texts.map(({ text }) => text) });
    const failing = findings.filter(({ level }) => level === "fail").length;
    console.log(`${screen.name} ${more.status} ${failing} failing${more.landed === path.split("?")[0] ? "" : ` → ${more.landed}`}`);
  } catch (error) {
    results.push({ ...screen, address: path, viewport, error: String(error).slice(0, 600) });
    console.log(`::warning::${screen.name} (${viewport}) didn't load: ${String(error).slice(0, 200)}`);
  }
  // After each one, so a job that's stopped still leaves what it saw.
  await writeFile(join(out, `walk-${part}.json`), JSON.stringify(results, null, 1));
}
await rm(join(out, "raw"), { force: true, recursive: true });
await browser.close();
console.log(`${results.length} screens, ${slug("/")}`);
