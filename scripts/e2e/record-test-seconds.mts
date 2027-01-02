import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";
import { isJsonObject } from "../../packages/utils/src/json.ts";

/**
 * Writes how long each test file takes in CI, which is what CI splits its parts by: `pnpm test:seconds <run id>...`,
 * with runs of `vitest.yml` and `e2e-main.yml` whose parts really ran. Give a few of each, since one machine can be
 * twice as fast as another. A suite none of them ran keeps what it has.
 */
const ROOT = resolve(import.meta.dirname, "../..");
const SHARED = "scripts/e2e/shard-durations.json";

/** By the folder each runs in. `name` is its part of a file that several share. */
const SUITES: Record<string, { file: string; name?: string }> = {
  "apps/api": { file: "apps/api/test-seconds.json" },
  "apps/main": { file: SHARED, name: "main" },
  "apps/sites": { file: SHARED, name: "sites" },
  "packages/core": { file: "packages/core/test-seconds.json" },
  "packages/player": { file: SHARED, name: "player" },
};

/** The jobs that run a part, and the folder of a part whose log doesn't name it. */
const JOBS = [
  { folder: "", part: /^vitest \((?:core and api|player) \d/u },
  { folder: "apps/main", part: /^e2e \(chromium \d/u },
  { folder: "apps/sites", part: /e2e \(sites \d/u },
];

const RUNS = new RegExp(String.raw` RUN .*/(?<folder>${Object.keys(SUITES).join("|")})$`, "u");
const VITEST_FILE = /[✓❯] +(?:\S+ +)?(?<path>\S+\.test\.tsx?) \(\d+ tests?.*\) +(?<ms>\d+)ms/u;

const PLAYWRIGHT_TEST =
  /✓ +\d+ \[\S+\] › (?<path>\S+\.(?:test|spec)\.ts):.* \((?<took>[\d.]+)(?<unit>ms|s|m)\)$/u;

const MS_PER_SECOND = 1000;

const PER_SECOND = new Map([
  ["m", 1 / 60],
  ["ms", MS_PER_SECOND],
  ["s", 1],
]);

/** `balancedSequencer` takes a file that isn't listed for a short one. `shard-tests.mts` guesses, so it gets them all. */
const WORTH_LISTING = 1;
const DECIMALS = 10;
const LOG_BYTES = 200_000_000;

/** By folder and then by file, each time it ran: a file can run in parts, and each part is weighed alike. */
type Seconds = Map<string, Map<string, number[]>>;

const runCommand = promisify(execFile);

async function gh(args: readonly string[]): Promise<string> {
  const { stdout } = await runCommand("gh", ["api", ...args], { maxBuffer: LOG_BYTES });
  return stdout;
}

function readLog(log: string, { found, start }: { found: Seconds; start: string }): void {
  let folder = start;
  const journeys = new Map<string, number>();

  const add = (path: string, took: number) => {
    const own = found.getOrInsertComputed(folder, () => new Map<string, number[]>());
    own.getOrInsertComputed(path, () => []).push(took);
  };

  for (const line of stripVTControlCharacters(log).split("\n")) {
    folder = RUNS.exec(line.trimEnd())?.groups?.folder ?? folder;
    const file = VITEST_FILE.exec(line)?.groups;
    const test = PLAYWRIGHT_TEST.exec(line.trimEnd())?.groups;

    if (file?.path) {
      add(file.path, Number(file.ms) / MS_PER_SECOND);
    } else if (test?.path) {
      const took = Number(test.took) / (PER_SECOND.get(test.unit ?? "") ?? 1);
      journeys.set(test.path, (journeys.get(test.path) ?? 0) + took);
    }
  }

  // Playwright names each test, and never their file's total.
  journeys.forEach((took, path) => add(path, took));
}

async function readRun(run: string): Promise<Seconds> {
  const listed = await gh([
    `repos/{owner}/{repo}/actions/runs/${run}/jobs?per_page=100`,
    "--jq",
    String.raw`.jobs[] | "\(.id) \(.name)"`,
  ]);

  const parts = listed.split("\n").flatMap((line) => {
    const [id = "", ...name] = line.split(" ");
    const job = JOBS.find(({ part }) => part.test(name.join(" ")));
    return job ? [{ id, start: job.folder }] : [];
  });

  const logs = await Promise.all(
    parts.map(async ({ id, start }) => ({
      log: await gh(["--allow-escape-sequences", `repos/{owner}/{repo}/actions/jobs/${id}/logs`]),
      start,
    })),
  );

  const found: Seconds = new Map();
  logs.forEach(({ log, start }) => readLog(log, { found, start }));
  return found;
}

function average(
  all: readonly ReadonlyMap<string, readonly number[]>[],
  { least }: { least: number },
): Record<string, number> {
  const paths = [...new Set(all.flatMap((one) => [...one.keys()]))].toSorted((one, other) =>
    one.localeCompare(other),
  );

  return Object.fromEntries(
    paths.flatMap((path) => {
      const took = all.flatMap((one) => one.get(path) ?? []);
      const mean = took.reduce((sum, seconds) => sum + seconds, 0) / took.length;
      return mean < least ? [] : [[path, Math.round(mean * DECIMALS) / DECIMALS] as const];
    }),
  );
}

async function write(folder: string, seconds: Record<string, number>): Promise<void> {
  const { file, name } = SUITES[folder] ?? { file: SHARED };
  const path = resolve(ROOT, file);
  const shared: unknown = name ? JSON.parse(await readFile(path, "utf8")) : null;
  const content = name && isJsonObject(shared) ? { ...shared, [name]: seconds } : seconds;
  await writeFile(path, `${JSON.stringify(content, null, 2)}\n`);
  process.stdout.write(`${folder}: ${Object.keys(seconds).length} files\n`);
}

const runs = await Promise.all(process.argv.slice(2).map((run) => readRun(run)));

if (runs.length === 0) {
  throw new Error("Usage: pnpm test:seconds <run id>...");
}

for (const [folder, { name }] of Object.entries(SUITES)) {
  const all = runs.flatMap((found) => found.get(folder) ?? []).filter((one) => one.size > 0);

  if (all.length > 0) {
    // oxlint-disable-next-line no-await-in-loop -- Three suites share a file.
    await write(folder, average(all, { least: name ? 0 : WORTH_LISTING }));
  }
}
