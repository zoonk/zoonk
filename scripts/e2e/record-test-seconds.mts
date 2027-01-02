import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";

/**
 * Writes how long each of Core's and the API's test files took in one CI run, which is what CI's parts are split by:
 * `pnpm test:seconds <run id>` with a `vitest.yml` run whose parts really ran. Files it leaves out took about as
 * little as one nobody timed yet.
 */
const ROOT = resolve(import.meta.dirname, "../..");
const SUITES = ["packages/core", "apps/api"] as const;
const WORTH_RECORDING_SECONDS = 3;
const MS_PER_SECOND = 1000;
const LOG_BYTES = 100_000_000;

const RUNS = new RegExp(String.raw` RUN .*/(?<suite>${SUITES.join("|")})$`, "u");
const FILE = /[✓❯]\s+(?:\S+\s+)?(?<path>\S+\.test\.ts) \(\d+ tests?.*\)\s+(?<ms>\d+)ms/u;

const runCommand = promisify(execFile);

async function gh(args: readonly string[]): Promise<string> {
  const { stdout } = await runCommand("gh", ["api", ...args], { maxBuffer: LOG_BYTES });
  return stdout;
}

/** Each part runs both suites, and turbo prints one after the other. */
function readSeconds(logs: readonly string[]): Map<string, Map<string, number>> {
  const seconds = new Map<string, Map<string, number>>(SUITES.map((suite) => [suite, new Map()]));

  for (const log of logs) {
    let own = seconds.get("");

    for (const line of stripVTControlCharacters(log).split("\n")) {
      const suite = RUNS.exec(line.trimEnd())?.groups?.suite;
      own = suite ? seconds.get(suite) : own;
      const file = FILE.exec(line)?.groups;

      if (file?.path && own) {
        const took = Number(file.ms) / MS_PER_SECOND;
        // One that runs once in each of several projects is weighed by its longest.
        own.set(file.path, Math.max(took, own.get(file.path) ?? 0));
      }
    }
  }

  return seconds;
}

const run = process.argv[2];

if (!run) {
  throw new Error("Usage: pnpm test:seconds <id of a vitest.yml run that replayed nothing>");
}

const jobs = await gh([
  `repos/{owner}/{repo}/actions/runs/${run}/jobs?per_page=100`,
  "--jq",
  '.jobs[] | select(.name | contains("core and api")) | .id',
]);

const logs = await Promise.all(
  jobs
    .trim()
    .split("\n")
    .map((id) => gh(["--allow-escape-sequences", `repos/{owner}/{repo}/actions/jobs/${id}/logs`])),
);

for (const [suite, seconds] of readSeconds(logs)) {
  if (seconds.size === 0) {
    throw new Error(
      `No file of ${suite} ran in ${run}: turbo replayed it, or the run isn't Vitest's.`,
    );
  }

  const kept = [...seconds]
    .filter(([, took]) => took >= WORTH_RECORDING_SECONDS)
    .map(([path, took]) => [path, Math.round(took)] as const)
    .toSorted(([one], [other]) => one.localeCompare(other));

  const path = resolve(ROOT, suite, "test-seconds.json");
  // oxlint-disable-next-line no-await-in-loop -- Two small files.
  await writeFile(path, `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
  process.stdout.write(`${suite}: ${kept.length} of ${seconds.size} files\n`);
}
