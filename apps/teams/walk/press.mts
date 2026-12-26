// press.mts <part>/<parts> [names]: presses every control that stays on each screen of world.json, on a phone and a laptop, as `verify:pages --press` does.
// Every write is aborted. A press that moves the page or draws over text fails, with a picture before and after.
// Each thing a press opened (menu, sheet, dialog, fold, tab) is pictured once in walk-out/open/, to be looked at.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { readTypeScale } from "../../../scripts/verify/craft-scale.mts";
import { warmUp } from "../../../scripts/verify/measure.mts";
import { OVERLAY } from "../../../scripts/verify/panels.mts";
import { launchPressBrowser } from "../../../scripts/verify/press-report.mts";
import { findServerPid } from "../../../scripts/verify/server-process.mts";
import { walkStates } from "../../../scripts/verify/states.mts";

const root = resolve(import.meta.dirname, "../../..");
const [, share = "1/1", only = ""] = process.argv.slice(2);
const [part = 1, parts = 1] = share.split("/").map(Number);
const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const language = process.env.WALK_LANGUAGE ?? "en";
const out = join(root, "walk-out", "press"); await mkdir(out, { recursive: true });
const browser = await chromium.launch(), pressIn = await launchPressBrowser();
const base = { actions: new Map<string, string>(), app: "teams", baseUrl: world.base, browser, out, serverPid: findServerPid(new URL(world.base)), shortcuts: null, throttle: false, typeScale: readTypeScale(root) };
const address = (path: string) => (language === "en" ? path : `/${language}${path === "/" ? "" : path}`);
const mine = world.screens.filter(({ name }: { name: string }) => !only || only.split(",").includes(name)).filter((_: unknown, index: number) => index % parts === part - 1);
const results: object[] = []; const from = Date.now();
const opened = join(root, "walk-out", "open"); await mkdir(opened, { recursive: true }); const seen = new Set<string>();
/** What a press opened, pictured once however many screens open it: the overlay alone names it, a fold is the whole screen. */
const keep = (name: string, viewport: string) => { let n = 0; return async (page: import("@playwright/test").Page, state: string) => {
  try {
    const over = page.locator(OVERLAY).last(), isOver = (await page.locator(OVERLAY).count()) > 0;
    const hash = (png: Buffer) => createHash("sha1").update(png).digest("hex");
    if (state !== "page" && isOver) { const key = `${viewport} ${hash(await over.screenshot({ animations: "disabled", timeout: 3000 }))}`; if (seen.has(key)) return; seen.add(key); }
    const png = await page.screenshot({ animations: "disabled" }), key = `${viewport} ${hash(png)}`; if (seen.has(key)) return; seen.add(key);
    if (state !== "page") await writeFile(join(opened, `${viewport}-${isOver ? "over" : "fold"}-${name}-${String((n += 1)).padStart(2, "0")}.png`), png);
  } catch { /* A panel gone before its picture is judged by the walk itself. */ }
}; };

for (const screen of mine) {
  const path = address(screen.path), target = { ...base, out: join(out, screen.name), storageState: screen.who ? { cookies: world.cookies[screen.who], origins: [] } : undefined } as never;
  await warmUp(target, path).catch(() => null);
  for (const viewport of ["phone", "laptop"] as const) {
    const at = Date.now();
    try {
      const { findings, pressRecords, ...coverage } = await walkStates(target, { capture: keep(screen.name, viewport), path, pressIn, viewport });
      const failing = findings.filter(({ level }) => level === "fail");
      results.push({ name: screen.name, viewport, path, findings, pressRecords, presses: coverage.presses?.pressed?.length ?? 0, held: coverage.presses?.held });
      console.log(`${failing.length ? "::warning::" : ""}${screen.name} ${viewport}: ${coverage.presses?.pressed?.length ?? 0} pressed, ${failing.length} failing, ${Math.round((Date.now() - at) / 1000)} s${failing.map(({ check, message }) => `\n    ${check}: ${message.slice(0, 260)}`).join("")}`);
    } catch (error) { results.push({ name: screen.name, viewport, path, error: String(error).slice(0, 500) }); console.log(`::warning::${screen.name} ${viewport} BROKE: ${String(error).slice(0, 260)}`); }
    await writeFile(join(out, `press-${part}.json`), JSON.stringify(results, null, 1));
  }
}
await browser.close(); await pressIn.close(); console.log(`${results.length} walks in ${Math.round((Date.now() - from) / 1000)} s`);
