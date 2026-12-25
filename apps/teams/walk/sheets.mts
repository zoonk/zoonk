// sheets.mts <phone|laptop> <part>/<parts> [names]: presses every button that isn't a link, on each screen of world.json, and every row of the
// menus they open. Each sheet, dialog and menu is pictured once in walk-out/sheets/<size>/, with what doesn't fit in it. Every save is aborted,
// but a press that sent one is made again with it let through: most only read a list (who to give it to). The database is thrown away after.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { VIEWPORTS } from "../../../scripts/verify/viewports.mts";
import { guardWrites } from "../../../scripts/verify/walk-guard.mts";

const root = resolve(import.meta.dirname, "../../..");
const [size = "phone", share = "1/1", only = ""] = process.argv.slice(2);
const viewport = size === "laptop" ? "laptop" : "phone";
const [part = 1, parts = 1] = share.split("/").map(Number);
const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const language = process.env.WALK_LANGUAGE ?? "en";
const out = join(root, "walk-out", "sheets", viewport); await mkdir(out, { recursive: true });
const DIALOG = "[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible", MENU = "[role=menu]:visible, [role=listbox]:visible";
const screens = world.screens.filter(({ name }: { name: string }) => (only ? only.split(",").includes(name) : !/^(site-|missing-page|certificate)/u.test(name))).filter((_: unknown, index: number) => index % parts === part - 1);
const address = (path: string) => new URL(language === "en" ? path : `/${language}${path === "/" ? "" : path}`, world.base).toString();

/** The buttons worth a press: not the frame's own, not two of one kind. Sent to the page whole. */
function markButtons() {
  const seen = new Map<string, number>(); const found: { id: number; name: string }[] = []; let id = 0;
  for (const e of document.querySelectorAll<HTMLElement>("button, [role=button]")) {
    const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (e.closest("nav, aside, [inert], [role=tablist], [data-slot=sidebar]") || e.matches(":disabled, [aria-disabled=true], [role=switch], [role=tab], [role=radio], [role=checkbox]")) continue;
    const text = (e.textContent ?? "").replaceAll(/\s+/g, " ").trim(), icon = e.querySelector("svg")?.getAttribute("class") ?? "";
    const kind = text && !/^[A-Z]{2}$/u.test(text) ? text : `${icon} ${e.className}`; const times = seen.get(kind) ?? 0; if (times >= 1) continue; seen.set(kind, times + 1);
    id += 1; e.dataset.pressMe = String(id); found.push({ id, name: (e.getAttribute("aria-label") ?? text).slice(0, 60) || icon });
  }
  return found.slice(0, 26);
}
/** What doesn't fit in what opened. */
function readFit(selector: string) {
  const all = [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.checkVisibility()); const box = all.at(-1); if (!box) return { tight: [], title: "", words: "" };
  const tight: string[] = [], linesOf = (r: Range) => new Set([...r.getClientRects()].filter((b) => b.width > 0.5).map((b) => Math.round(b.top))).size, name = (e: Element) => (e.textContent ?? "").replaceAll(/\s+/g, " ").trim().slice(0, 60);
  const frame = box.getBoundingClientRect(); if (frame.left < -1 || frame.right > innerWidth + 1) tight.push(`it is wider than the screen (${Math.round(frame.left)} to ${Math.round(frame.right)} of ${innerWidth})`); if (frame.top < -1) tight.push(`its top is off the screen by ${Math.round(-frame.top)} px`);
  for (const e of box.querySelectorAll<HTMLElement>("*")) { const c = getComputedStyle(e); if (!e.checkVisibility() || c.clipPath === "inset(50%)") continue; if (e.scrollWidth > e.clientWidth + 2 && c.overflowX !== "visible" && c.overflowX !== "auto" && c.overflowX !== "scroll" && e.clientWidth > 8 && !e.matches("textarea, input")) tight.push(`"${name(e)}" is cut by ${e.scrollWidth - e.clientWidth} px`); }
  const texts = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) { const node = texts.currentNode as Text, e = node.parentElement; if (!e || !e.checkVisibility() || e.closest("[aria-hidden=true], svg, script, style") || getComputedStyle(e).hyphens === "auto") continue;
    for (const m of node.data.matchAll(/[\p{L}\p{N}]{4,}/gu)) { if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(m[0])) continue; const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); if (linesOf(r) > 1) tight.push(`"${m[0]}" breaks in the middle, in "${name(e)}"`); } }
  for (const e of box.querySelectorAll<HTMLElement>("[data-slot=list-row-title]")) { const row = e.closest<HTMLElement>("[data-slot=list-row], a, button, li, div"); if (!row) continue; const r = document.createRange(); r.selectNodeContents(e); if (linesOf(r) > 2 && e.getBoundingClientRect().width < row.getBoundingClientRect().width * 0.5) tight.push(`"${name(e)}" is squeezed into ${linesOf(r)} lines`); }
  for (const e of box.querySelectorAll<HTMLSelectElement>("select")) { const c = getComputedStyle(e), pen = document.createElement("canvas").getContext("2d")!; pen.font = c.font; const words = e.selectedOptions[0]?.textContent?.trim() ?? "", over = pen.measureText(words).width - (e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)); if (over > 4) tight.push(`the menu "${words}" is cut by ${Math.round(over)} px`); }
  const empty = [...box.querySelectorAll<HTMLElement>("button, input:not([type=file]):not([type=hidden]), textarea, select")].filter((e) => e.checkVisibility() && !(e.getAttribute("aria-label") ?? e.textContent ?? "").trim() && !e.getAttribute("aria-labelledby") && !(e as HTMLInputElement).labels?.length && !e.getAttribute("placeholder")); if (empty.length) tight.push(`${empty.length} control(s) with no name`);
  return { tight: [...new Set(tight)].slice(0, 8), title: name(box.querySelector("[data-slot=drawer-title], [data-slot=alert-dialog-title], [data-slot=dialog-title], h1, h2") ?? box), words: (box.innerText ?? "").slice(0, 3000) };
}

const browser = await chromium.launch(); const known = new Set<string>(); const results: object[] = []; const from = Date.now(); let pictures = 0;
const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

async function keep(page: Page, screen: string, how: string, selector: string) {
  const over = page.locator(selector).last(); await wait(page, 350);
  const fit = await page.evaluate(readFit, selector.replaceAll(":visible", "")); const key = createHash("sha1").update(`${selector} ${fit.words.replaceAll(/\d+/gu, "0")}`).digest("hex");
  if (known.has(key)) return; known.add(key); pictures += 1;
  const file = `${screen}-${String(pictures).padStart(3, "0")}.png`; await page.screenshot({ animations: "disabled", path: join(out, file) });
  // A sheet that scrolls is pictured whole too.
  const inner = await over.evaluate((e) => Math.max(...[e, ...e.querySelectorAll("*")].map((n) => (getComputedStyle(n).overflowY === "auto" || getComputedStyle(n).overflowY === "scroll" ? n.scrollHeight - n.clientHeight : 0)))).catch(() => 0);
  results.push({ screen, how, file, ...fit, hidden: inner, words: undefined });
  if (fit.tight.length) console.log(`::warning::${screen}, ${how}: ${fit.tight.join("; ")}`);
}

for (const screen of screens) {
  const at = Date.now(); const context = await browser.newContext({ ...VIEWPORTS[viewport], deviceScaleFactor: viewport === "phone" ? 2 : 1, storageState: screen.who ? { cookies: world.cookies[screen.who], origins: [] } : undefined } as never);
  const page = await context.newPage(); page.setDefaultTimeout(4000); page.on("dialog", (d) => void d.dismiss()); const guard = await guardWrites(page); const url = address(screen.path);
  const open = async () => { guard.loading(true); await page.goto(url, { waitUntil: "load", timeout: 40_000 }); await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => null); guard.loading(false); await wait(page, 250); };
  let opened = 0;
  try {
    await open(); const landed = page.url(); const buttons = await page.evaluate(markButtons);
    for (const { id, name } of buttons) {
      try {
        const button = page.locator(`[data-press-me="${id}"]`);
        if ((await button.count()) === 0) { await open(); await page.evaluate(markButtons); }
        const blocked = guard.blocked(); await button.first().click({ timeout: 2500 }); await wait(page, 450);
        if (guard.blocked() > blocked) { await open(); await page.evaluate(markButtons); guard.loading(true); await page.locator(`[data-press-me="${id}"]`).first().click({ timeout: 2500 }); await wait(page, 1600); guard.loading(false); }
        if (await page.locator(DIALOG).count()) { opened += 1; await keep(page, screen.name, `“${name}”`, DIALOG); }
        else if (await page.locator(MENU).count()) {
          opened += 1; await keep(page, screen.name, `“${name}”`, MENU); const rows = await page.locator("[role=menuitem]:visible").count();
          for (let row = 0; row < Math.min(rows, 9); row += 1) {
            if (!(await page.locator(MENU).count())) { if (page.url() !== landed || (await page.locator(DIALOG).count())) { await open(); await page.evaluate(markButtons); } await page.locator(`[data-press-me="${id}"]`).first().click({ timeout: 2500 }); await wait(page, 350); }
            const item = page.locator("[role=menuitem]:visible").nth(row); const words = ((await item.textContent()) ?? "").trim().slice(0, 50); if ((await item.getAttribute("href")) !== null) continue;
            const held = guard.blocked(); await item.click({ timeout: 2500 }); await wait(page, 500);
            if (guard.blocked() > held) { await open(); await page.evaluate(markButtons); await page.locator(`[data-press-me="${id}"]`).first().click({ timeout: 2500 }); await wait(page, 350); guard.loading(true); await page.locator("[role=menuitem]:visible").nth(row).click({ timeout: 2500 }); await wait(page, 1600); guard.loading(false); }
            if (await page.locator(DIALOG).count()) { await keep(page, screen.name, `“${name}” › “${words}”`, DIALOG); await page.keyboard.press("Escape"); await wait(page, 350); }
          }
        }
        await page.keyboard.press("Escape"); await wait(page, 300);
        const isChanged = page.url() !== landed || (await page.locator(`${DIALOG}, ${MENU}`).count()) > 0 || (await page.locator(`[data-press-me="${id}"]`).count()) === 0;
        if (isChanged) { await open(); await page.evaluate(markButtons); }
      } catch (error) { console.log(`${screen.name}: “${name}” ${String(error).split("\n")[0]!.slice(0, 140)}`); await open().catch(() => null); await page.evaluate(markButtons).catch(() => null); }
    }
    console.log(`${screen.name}: ${buttons.length} buttons, ${opened} opened something, ${Math.round((Date.now() - at) / 1000)} s`);
  } catch (error) { console.log(`::warning::${screen.name} BROKE: ${String(error).slice(0, 200)}`); }
  await context.close(); await writeFile(join(out, `sheets-${part}.json`), JSON.stringify(results, null, 1));
}
await browser.close(); console.log(`${pictures} pictures in ${Math.round((Date.now() - from) / 1000)} s`);
