import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism, homedir, totalmem } from "node:os";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { isJsonObject } from "../../packages/utils/src/json.ts";
import { isHeldByRelease, queueDirectory } from "./lines.mts";
import { type QueueRecord, readQueueRecords, usualSeconds } from "./load-queue.mts";
import {
  applyCommandExit,
  getPnpmCommand,
  getTypedLaunch,
  runForegroundCommand,
} from "./process.mts";
import { type Job, memoryFor, watchRoom } from "./room.mts";
import { readStacksGrowthGb } from "./server-line.mts";
import { type Place, type Ticket, getNeighbors, joinLine, labelOf } from "./ticket-line.mts";

const GIGABYTE = 1024 ** 3;
// EX_TEMPFAIL: the job didn't run, and can run later or elsewhere.
const BUSY_EXIT_CODE = 75;
// EX_USAGE: the job can't run this way.
const USAGE_EXIT_CODE = 64;

// A job that always runs gets this share of the machine, servers, simulators and agents included.
const GIGABYTES_PER_JOB = 20;
const CORES_PER_SLOT = 8;
const MAX_JOB_CORES = 6;
// What a job keeps busy on average, builds included.
const CORES_IN_USE_PER_JOB = 3;
const ROUND = 10;
// What a command without a history counts as: longer than three jobs in four.
const UNKNOWN_JOB_SECONDS = 120;
const STEPS_BACK_FOR_SECONDS = 1200;
const RELEASE_POLL_MS = 2000;

const logDirectory =
  process.env.ZOONK_QUEUE_LOG_DIR ??
  (process.env.ZOONK_QUEUE_DIR ? undefined : join(homedir(), ".cache", "zoonk", "load"));

function positiveInteger(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

const cpus = availableParallelism();

const fixedSlots = positiveInteger(process.env.ZOONK_QUEUE_SLOTS);

/** How many jobs always run at once, however full the machine is. */
export const queueSlots =
  fixedSlots ??
  Math.max(
    1,
    Math.min(
      Math.floor(totalmem() / GIGABYTE / GIGABYTES_PER_JOB),
      Math.floor(cpus / CORES_PER_SLOT),
    ),
  );

export const queueJobCores =
  positiveInteger(process.env.ZOONK_QUEUE_CORES) ??
  Math.max(1, Math.min(MAX_JOB_CORES, Math.floor(cpus / queueSlots)));

/** How many run at once while the machine has room for them. */
const mostJobs = fixedSlots ?? Math.max(queueSlots, Math.floor(cpus / CORES_IN_USE_PER_JOB));

export type QueueTurn = {
  environment: { ZOONK_QUEUE_CORES: string; ZOONK_QUEUE_TICKET: string };
  release: () => void;
};

function recordQueueEvent(event: QueueRecord): void {
  if (!logDirectory || process.env.CI) {
    return;
  }

  try {
    mkdirSync(logDirectory, { recursive: true });
    const day = event.at.slice(0, 10);
    appendFileSync(join(logDirectory, `queue-${day}.jsonl`), `${JSON.stringify(event)}\n`);
  } catch {
    // Telemetry never blocks or fails a queued job.
  }
}

/** How long a ticket's command usually takes, which ends its name. */
const secondsOf = (ticket: Ticket) => labelOf(ticket) ?? Infinity;

const roundTenth = (value: number) => Math.round(value * ROUND) / ROUND;

function stopForGitHub({ reason, workflow }: { reason: string; workflow: string }): never {
  const branch =
    spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" }).stdout?.trim() ||
    "<branch>";

  process.stderr.write(
    [
      `The machine is busy (${reason}), so this whole suite runs on GitHub instead.`,
      `If a pull request is already open for ${branch}, pushing already runs this check automatically.`,
      `Otherwise commit, push and run \`gh workflow run ${workflow} --ref ${branch}\`, then follow it with \`gh run list --branch ${branch}\`.`,
      "A narrowed run (a file, a filter, a task list) still runs here.",
      "",
    ].join("\n"),
  );

  // oxlint-disable-next-line unicorn/no-process-exit -- the suite stops before it starts anything.
  process.exit(BUSY_EXIT_CODE);
}

const SHELL = /^(?:ba|da|z)?sh$/u;
const SHELL_FILE = /\.(?:ba|da|z)?sh$/u;
const INLINE_COMMAND = /^-\w*c/u;

/** `bash round.sh` or `./round.sh`, but not `sh -c "…"`. */
function isScriptFile(command: string, args: string[]): boolean {
  const name = basename(command);

  return (
    SHELL_FILE.test(name) || (SHELL.test(name) && !args.some((arg) => INLINE_COMMAND.test(arg)))
  );
}

function refuseScriptFile(): never {
  process.stderr.write(
    [
      "pnpm dev:queue takes one heavy command, not a script file: a script keeps its turn while it waits or does light work, and everyone in line waits with it.",
      "Start the script by itself, and inside it put `pnpm dev:queue` before each heavy command. `pnpm start`, `pnpm build`, the test scripts and the Makefiles already queue.",
      "",
    ].join("\n"),
  );

  // oxlint-disable-next-line unicorn/no-process-exit -- it stops before the script starts anything.
  process.exit(USAGE_EXIT_CODE);
}

function expectedSeconds(command: string): number {
  try {
    const records = logDirectory
      ? readQueueRecords({ directory: logDirectory, since: new Date(Date.now() - MS_PER_WEEK) })
      : [];

    return Math.max(1, Math.round(usualSeconds(records, command) ?? UNKNOWN_JOB_SECONDS));
  } catch {
    // An unreadable log only costs the job its estimate, never its turn.
    return UNKNOWN_JOB_SECONDS;
  }
}

/**
 * A waiting job lets one that usually takes at most half as long go first, so a 20-second test
 * doesn't wait behind a row of builds. After 20 minutes it keeps its place, so it always gets a turn.
 */
function letsShorterJobPass({
  behind,
  expected,
  waited,
}: {
  behind: Ticket[];
  expected: number;
  waited: number;
}): boolean {
  return (
    waited < STEPS_BACK_FOR_SECONDS &&
    behind.some((ticket) => !ticket.startedAt && secondsOf(ticket) * 2 <= expected)
  );
}

/**
 * Waits for this process's turn: `queueSlots` jobs always run, and the next in line starts beside them
 * while the machine has memory for it. First come, first served, except that a long job lets short
 * ones pass. Returns nothing when there's no turn to take (CI, or already inside a queued job). Pass
 * the turn's `environment` to the job's processes, so a queued step inside it starts at once instead of
 * waiting behind it. The turn lasts until `release` or until this process exits.
 *
 * `holdsDevice` is for a job that took a simulator or an emulator's place already: a release may wait
 * for that device, so the job finishes instead of waiting for the release.
 *
 * A whole suite that GitHub's `github` workflow also runs doesn't wait: on a busy machine, waiting
 * for a turn usually takes longer than GitHub's whole run, so it stops and says how to run it there.
 */
export async function waitForTurn({
  command = process.env.npm_lifecycle_event ?? basename(process.argv[1] ?? "turn"),
  github,
  holdsDevice = false,
}: { command?: string; github?: string; holdsDevice?: boolean } = {}): Promise<
  QueueTurn | undefined
> {
  if (process.env.CI || process.env.ZOONK_QUEUE_TICKET) {
    return undefined;
  }

  const expected = expectedSeconds(command);
  const line = joinLine({ directory: queueDirectory, label: String(expected) });
  const isHeld = () => !holdsDevice && isHeldByRelease();
  const fits = watchRoom(memoryFor(expected));

  const state: { beside: number; grantedAt?: number; released: boolean; waited: number } = {
    beside: 0,
    released: false,
    waited: 0,
  };

  const seenAt = new Map<string, number>();

  /**
   * One that waits takes all its memory from now on. An older checkout's doesn't say when it started,
   * but it had by the time this job first saw it run.
   */
  function toJob(ticket: Ticket): Job {
    const { name, startedAt } = ticket;

    if (startedAt === undefined && !seenAt.has(name)) {
      seenAt.set(name, Date.now());
    }

    return {
      gigabytes: memoryFor(secondsOf(ticket)),
      startedAt: startedAt || seenAt.get(name) || Date.now(),
    };
  }

  function canStart(place: Place): boolean {
    const neighbors = getNeighbors({ always: queueSlots, place });
    state.beside = neighbors.filter(({ startedAt }) => startedAt !== false).length;

    return (
      !isHeld() &&
      (neighbors.length < queueSlots ||
        (neighbors.length < mostJobs &&
          fits({
            growthGb: readStacksGrowthGb,
            running: neighbors.map((ticket) => toJob(ticket)),
          })))
    );
  }

  function release(): void {
    if (state.released) {
      return;
    }

    state.released = true;
    line.leave();
    process.off("exit", release);

    if (state.grantedAt !== undefined) {
      recordQueueEvent({
        at: new Date().toISOString(),
        command,
        ranSec: roundTenth((performance.now() - state.grantedAt) / 1000),
        startedBeside: state.beside,
        waitedSec: roundTenth(state.waited),
      });
    }
  }

  process.once("exit", release);
  const ahead = line.getAhead()?.length ?? 0;

  const releaseFirst = isHeld();

  if (github && (releaseFirst || ahead >= queueSlots)) {
    recordQueueEvent({ at: new Date().toISOString(), command, deferred: github, waitedSec: 0 });

    release();
    stopForGitHub({
      reason: releaseFirst ? "a release goes first" : `${ahead} jobs ahead`,
      workflow: github,
    });
  }

  if (releaseFirst) {
    process.stderr.write("Waiting for a turn: a release goes first on this machine.\n");
  } else if (ahead >= queueSlots) {
    process.stderr.write(
      `Waiting for a turn: ${ahead} jobs ahead. ${queueSlots} always run at once, more while the machine has memory for them.\n`,
    );
  }

  state.waited = await line.waitSeconds(canStart, ({ behind, waited }) =>
    letsShorterJobPass({ behind, expected, waited }),
  );

  state.grantedAt = performance.now();

  return {
    environment: { ZOONK_QUEUE_CORES: String(queueJobCores), ZOONK_QUEUE_TICKET: line.ticket },
    release,
  };
}

/** Before taking a simulator or an emulator's place, so nobody keeps one from a release while held back by it. */
export async function waitForRelease(): Promise<void> {
  if (!isHeldByRelease()) {
    return;
  }

  process.stderr.write("Waiting: a release goes first on this machine.\n");

  while (isHeldByRelease()) {
    // oxlint-disable-next-line no-await-in-loop -- polls until the release is done
    await sleep(RELEASE_POLL_MS);
  }
}

/** Whether pnpm appended arguments to the script that started this, such as a file to test. */
function isNarrowed(): boolean {
  const {
    npm_lifecycle_event: event,
    npm_lifecycle_script: script,
    npm_package_json: manifest,
  } = process.env;

  if (!event || !manifest) {
    return false;
  }

  const parsed: unknown = JSON.parse(readFileSync(manifest, "utf8"));
  const declared = isJsonObject(parsed) && isJsonObject(parsed.scripts) && parsed.scripts[event];
  return typeof declared === "string" && script !== declared;
}

async function runQueue(): Promise<void> {
  // `--github <workflow>` marks a whole suite that workflow also runs; with no command, it only
  // checks before a script's own steps.
  const argv = process.argv.slice(2);
  const marked = argv[0] === "--github";
  const [command, ...args] = marked ? argv.slice(2) : argv;
  const github = marked && !isNarrowed() ? argv[1] : undefined;

  if (!command && marked && !github) {
    return;
  }

  if (command && isScriptFile(command, args)) {
    refuseScriptFile();
  }

  const label = command ? [command, ...args.slice(0, 2)].join(" ") : (github ?? "check");
  const turn = await waitForTurn({ command: label, github });

  if (command) {
    const pnpm = getPnpmCommand(process.env);
    const { currentDirectory, environment } = getTypedLaunch("dev:queue");

    const result = await runForegroundCommand({
      args: [...pnpm.args, "exec", command, ...args],
      command: pnpm.command,
      currentDirectory,
      environment: { ...environment, ...turn?.environment },
    });

    turn?.release();
    applyCommandExit(result);
  }
}

if (import.meta.main) {
  await runQueue();
}
