// big.mts [give]: the company of 5,000. `give` alone takes only the pictures of picking among its 125 teams.
//  First byte and whole page, three times each, and giving a course to everybody.
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { openScreen, waitForQuiet } from "../../../scripts/verify/browser.mts";
import { measureFrames } from "../../../scripts/verify/content-frames.mts";
import { readProbe } from "../../../scripts/verify/probe.mts";

const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const out = resolve(import.meta.dirname, "../../../walk-out/big");
await mkdir(out, { recursive: true });
const C = "/c/oakmere-markets";
const browser = await chromium.launch();
const onlyGive = process.argv[2] === "give";
const middle = (n: number[]) => n.toSorted((a, b) => a - b)[Math.floor(n.length / 2)] ?? null;
const table: object[] = [];
const links = async (who: string, from: string, match: RegExp) => { const s = await openScreen({ actions: new Map(), browser, scheme: "light", storageState: { cookies: world.cookies[who], origins: [] }, viewport: "laptop" }); await s.page.goto(world.base + from, { waitUntil: "load" }); await waitForQuiet(s.page, s.traffic); const all = await s.page.locator("a[href]").evaluateAll((a) => a.map((x) => new URL((x as HTMLAnchorElement).href).pathname)); await s.context.close(); return all.find((a) => match.test(a)); };
const course = await links("olive", `${C}/courses`, /\/courses\/[\da-f-]{36}$/u), team = await links("olive", `${C}/people/teams`, /\/people\/teams\/[\da-f-]{36}$/u), person = await links("olive", `${C}/people`, /\/people\/[\da-f-]{36}$/u), law = await links("olive", `${C}/required`, /\/required\/[\da-f-]{36}$/u);
const pages: [string, string, string | undefined][] = [["olive", "Today", C], ["olive", "Courses", `${C}/courses`], ["olive", "A course", course], ["olive", "A course's people", course && `${course}/people`], ["olive", "People", `${C}/people`], ["olive", "A person", person], ["olive", "Teams", `${C}/people/teams`], ["olive", "A team", team], ["olive", "Results", `${C}/results`], ["olive", "Required", `${C}/required`], ["olive", "A requirement", law], ["olive", "Records", `${C}/proof`], ["olive", "History", `${C}/settings/history`], ["olive", "Billing", `${C}/settings/billing`], ["lena", "Today, as a lead", C], ["lena", "My team, as a lead", `${C}/team`], ["lena", "A course, as a lead", course]];
for (const [who, name, path] of onlyGive ? [] : pages) {
  if (!path) { table.push({ name, who, missing: true }); continue; }
  const runs: { content: number | null; status: number | null; ttfb: number }[] = [];
  for (let run = 0; run < 4; run += 1) {
    const s = await openScreen({ actions: new Map(), browser, scheme: "light", storageState: { cookies: world.cookies[who], origins: [] }, viewport: "laptop" });
    try {
      const response = await s.page.goto(world.base + path, { waitUntil: "load", timeout: 60_000 });
      await waitForQuiet(s.page, s.traffic);
      const probe = await s.page.evaluate(readProbe);
      const { contentMs } = measureFrames(probe?.mainFrames ?? [], probe?.fcp ?? null);
      // The first one warms the server.
      if (run > 0) runs.push({ content: contentMs, status: response?.status() ?? null, ttfb: response?.request().timing().responseStart ?? -1 });
      if (run === 3) await s.page.screenshot({ fullPage: name !== "Records", path: join(out, `${name.toLowerCase().replaceAll(/[^a-z]+/g, "-")}.png`) });
    } catch (error) { table.push({ name, who, error: String(error).slice(0, 300) }); } finally { await s.context.close(); }
  }
  const row = { name, who, path, status: runs[0]?.status, ttfb: middle(runs.map((r) => Math.round(r.ttfb))), content: middle(runs.flatMap((r) => (r.content === null ? [] : [Math.round(r.content)]))), runs };
  table.push(row);
  console.log(`${name.padEnd(24)} first byte ${row.ttfb} ms, page ${row.content} ms`);
}
// Picking one of 125 teams: the sheet, a name half typed, the team picked, the search emptied, and a second one.
for (const viewport of ["phone", "laptop"] as const) {
  const seen = await openScreen({ actions: new Map(), browser, scheme: "light", storageState: { cookies: world.cookies.olive, origins: [] }, viewport });
  const { page } = seen; page.setDefaultTimeout(15_000); const picture = (name: string) => page.screenshot({ animations: "disabled", path: join(out, `teams-${viewport}-${name}.png`) });
  try {
    await page.goto(world.base + course!); await waitForQuiet(page, seen.traffic);
    await page.getByRole("button", { name: /^Give( it to…)?$/u }).click(); const sheet = page.getByRole("dialog"), search = sheet.getByRole("searchbox"); await search.waitFor(); await page.waitForTimeout(500); await picture("1-opened");
    await search.fill("Shop 5"); await page.waitForTimeout(300); await picture("2-typed"); console.log(viewport, "Shop 5 finds", (await sheet.getByRole("checkbox").evaluateAll((all) => all.map((e) => e.closest("label")?.innerText.split("\n")[0]))).join(", "));
    await sheet.getByText("Shop 57", { exact: true }).click(); await search.press("Enter"); await page.waitForTimeout(900); console.log(viewport, "after Enter in the search the sheet is", (await sheet.isVisible()) ? "still open" : "CLOSED"); await picture("3-picked");
    await search.fill(""); await page.waitForTimeout(300); await picture("4-emptied");
    await search.fill("nothing like this"); await page.waitForTimeout(300); await picture("5-none");
    await search.fill("Shop 12"); await sheet.getByText("Shop 12", { exact: true }).click(); await page.waitForTimeout(900); await picture("6-two");
  } catch (error) { console.log(`::warning::teams ${viewport}: ${String(error).slice(0, 300)}`); await picture("failed"); }
  await seen.context.close();
}
if (onlyGive) { await browser.close(); process.exit(0); }
// Search as somebody types, and a course to everybody.
const s = await openScreen({ actions: new Map(), browser, scheme: "light", storageState: { cookies: world.cookies.olive, origins: [] }, viewport: "laptop" });
s.page.setDefaultTimeout(30_000);
const timed = async (name: string, run: () => Promise<unknown>) => { const from = Date.now(); try { await run(); table.push({ name, who: "olive", content: Date.now() - from }); console.log(`${name.padEnd(24)} ${Date.now() - from} ms`); } catch (error) { table.push({ name, who: "olive", error: String(error).slice(0, 400) }); console.log(`::warning::${name}: ${String(error).slice(0, 200)}`); await s.page.screenshot({ path: join(out, `failed-${name.toLowerCase().replaceAll(/[^a-z]+/g, "-")}.png`) }); } };
await s.page.goto(`${world.base}${C}/people`); await waitForQuiet(s.page, s.traffic);
await timed("Search for a person", async () => { await s.page.getByRole("searchbox").or(s.page.getByRole("textbox")).first().fill("Jude Hart 4999"); await s.page.getByText("Jude Hart 4999").first().waitFor(); });
if (course) {
  await s.page.goto(world.base + course); await waitForQuiet(s.page, s.traffic);
  await timed("Give opens, with everybody counted", async () => { await s.page.getByRole("button", { name: /^Give( it to…)?$/u }).click(); await s.page.getByRole("dialog").getByText("Everyone", { exact: true }).click(); await s.page.getByRole("button", { name: /^Give it to/u }).waitFor(); });
  await s.page.screenshot({ path: join(out, "give-everyone.png") });
  await timed("Give it to everybody", async () => { await s.page.getByRole("button", { name: /^Give it/u }).last().click(); await s.page.locator("[data-slot=drawer-popup]").waitFor({ state: "hidden" }); });
  await s.page.waitForTimeout(1500); await s.page.screenshot({ path: join(out, "given-everyone.png") });
}
await writeFile(join(out, "big.json"), JSON.stringify(table, null, 1));
await browser.close();
