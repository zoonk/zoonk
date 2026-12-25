import { LAPTOP, PHONE, type World, fact, look, note, pause, readLogs, seen } from "./base.mts";
import { makeCompany, openMember } from "./company.mts";

const QUIET = 330_000, EACH = 5;

/** Alone on the test version: nobody asks for anything for five and a half minutes, then somebody opens Today. Five times on a phone, five on a laptop, in turn. */
export async function rowquiet(world: World) {
  const company = await makeCompany();
  const people = { laptop: (await openMember(world, company, "owner", LAPTOP)).page, phone: (await openMember(world, company, "owner", PHONE)).page };
  const waits: Record<string, number[]> = { laptop: [], phone: [] }, again: number[] = [];
  const open = async (page: typeof people.phone) => {
    const from = Date.now();
    await page.goto(`/c/${company.address}`, { timeout: 60_000 });
    await page.getByRole("heading", { level: 1, name: "Today" }).first().waitFor({ timeout: 60_000 });
    const title = Date.now() - from;
    const painted = await page.evaluate(() => Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1));
    const first = await page.evaluate(() => Math.round((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).responseStart));
    return { first, painted, title };
  };
  for (const page of Object.values(people)) await open(page);
  let tries = 0;
  while ((waits.laptop!.length < EACH || waits.phone!.length < EACH) && (tries += 1) <= 12) {
    const name = waits.phone!.length <= waits.laptop!.length ? "phone" : "laptop", page = people[name];
    for (const one of Object.values(people)) await one.goto("about:blank");
    const quiet = Date.now();
    await pause(QUIET);
    const before = seen.length, from = Date.now();
    const first = await open(page);
    if (waits[name]!.length === 0) await look(page, `quiet-${name}`);
    const second = await open(page);
    await pause(20_000);
    const ids = new Set(seen.slice(before).map(({ id }) => id));
    const rows = [...(await readLogs(world.teams, quiet + 12_000)), ...(await readLogs(world.api, quiet + 12_000))];
    const between = rows.filter((row) => new Date(row.timestamp).getTime() < from - 500);
    for (const row of rows.filter(({ requestId }) => ids.has(requestId))) note("after quiet", name, row.requestPath, row.statusCode, row.requestDurationMs, row.events);
    fact("quiet", `${between.length === 0 ? "MEASURED" : "NOT QUIET"}\t${name}: Today's title after ${first.title} ms (first byte ${first.first}, first paint ${first.painted}), then again ${second.title} ms${between.length ? `; ${between.length} other requests in between: ${[...new Set(between.map(({ requestPath }) => String(requestPath).split("?")[0]))].slice(0, 4).join(" ")}` : ""}`);
    if (between.length === 0) { waits[name]!.push(first.title); again.push(second.title); }
  }
  const middle = (all: number[]) => [...all].toSorted((a, b) => a - b)[Math.floor(all.length / 2)];
  fact("quiet", `MEASURED\tphone ${waits.phone!.join(", ")} (middle ${middle(waits.phone!)}); laptop ${waits.laptop!.join(", ")} (middle ${middle(waits.laptop!)}); right after, ${again.join(", ")} (middle ${middle(again)}) ms`);
}
