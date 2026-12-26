// times.mts : how long the server takes for each whole page of the company of 5,000, 40 times each, with no browser in the way.
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const world = JSON.parse(readFileSync(join(import.meta.dirname, "world.json"), "utf8"));
const out = resolve(import.meta.dirname, "../../../walk-out/times"); await mkdir(out, { recursive: true });
const C = "/c/oakmere-markets", RUNS = 40;
const cookie = (who: string) => world.cookies[who].map((c: { name: string; value: string }) => `${c.name}=${c.value}`).join("; ");
async function get(who: string, path: string) { const from = performance.now(); const response = await fetch(world.base + path, { headers: { cookie: cookie(who) }, redirect: "manual" }); const text = await response.text(); return { ms: performance.now() - from, status: response.status, text }; }
const find = async (who: string, from: string, match: RegExp) => { const { text } = await get(who, from); return text.match(match)?.[0]; };
const ID = "[\\da-f]{8}-[\\da-f-]{27}";
const course = await find("olive", `${C}/courses`, new RegExp(`${C}/courses/${ID}`, "u")), team = await find("olive", `${C}/people/teams`, new RegExp(`${C}/people/teams/${ID}`, "u")), person = await find("olive", `${C}/people`, new RegExp(`${C}/people/${ID}`, "u")), law = await find("olive", `${C}/required`, new RegExp(`${C}/required/${ID}`, "u"));
const pages: [string, string, string | undefined][] = [["olive", "Today", C], ["olive", "Courses", `${C}/courses`], ["olive", "A course", course], ["olive", "A course's people", course && `${course}/people`], ["olive", "People", `${C}/people`], ["olive", "A person", person], ["olive", "Teams", `${C}/people/teams`], ["olive", "A team", team], ["olive", "Results", `${C}/results`], ["olive", "Required", `${C}/required`], ["olive", "A requirement", law], ["olive", "Records", `${C}/proof`], ["olive", "History", `${C}/settings/history`], ["olive", "Billing", `${C}/settings/billing`], ["lena", "Today, as a lead", C], ["lena", "My team, as a lead", `${C}/team`], ["lena", "A course, as a lead", course]];
const table: object[] = [];
for (const [who, name, path] of pages) {
  if (!path) { console.log(name, "not found"); table.push({ missing: true, name }); continue; }
  const runs: number[] = []; let status = 0, size = 0;
  for (let run = 0; run < RUNS + 5; run += 1) { const one = await get(who, path); status = one.status; size = one.text.length; if (run >= 5) runs.push(one.ms); }
  runs.sort((a, b) => a - b); const at = (share: number) => Math.round((runs[Math.floor((runs.length - 1) * share)] ?? 0) * 10) / 10;
  table.push({ middle: at(0.5), name, path, size, slow: at(0.9), status }); console.log(`${name.padEnd(22)} ${status} middle ${at(0.5)} ms, nine in ten under ${at(0.9)} ms, ${size} letters`);
}
await writeFile(join(out, "times.json"), JSON.stringify(table, null, 1));
