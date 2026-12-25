import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUT, clean, closeBrowser, fact, note, openWorld, pause, pub, readLogs, save, seen, trouble } from "./base.mts";

const rows = process.env.ONLINE_ROWS!.trim().split(/\s+/u);
export const withs = Object.fromEntries((process.env.ONLINE_WITH ?? "").split(/\s+/u).filter(Boolean).map((pair) => pair.split("=") as [string, string]));

const world = await openWorld();
pub("setup", "ready");
note("deployed", new Date(world.teams.dep.createdAt).toISOString(), "commit", process.env.ONLINE_SHA);

for (const row of rows) {
  const from = Date.now();
  try {
    const run = ((await import(`./row${row}.mts`)) as Record<string, (w: typeof world, withs: Record<string, string>) => Promise<void>>)[`row${row}`]!;
    await run(world, withs);
    pub(row, "ok", Math.round((Date.now() - from) / 1000));
  } catch (error) {
    note("ROW STOPPED", row, error);
    fact(row, `STOPPED\t${String(error).split("\n")[0]}`);
    pub(row, "stopped", Math.round((Date.now() - from) / 1000));
  }
}
await closeBrowser();

// What the servers say of this run: each request's time, and every line they wrote.
await pause(25_000);
for (const target of [world.teams, world.api]) {
  const kept = await readLogs(target, world.since - 5000);
  save(`logs-${target.app}.json`, JSON.stringify(kept));
  note("requests in the log of", target.app, kept.length);
}
writeFileSync(join(OUT, "seen.json"), clean(JSON.stringify(seen)));
writeFileSync(join(OUT, "trouble.json"), clean(JSON.stringify(trouble)));
process.exit(0);
