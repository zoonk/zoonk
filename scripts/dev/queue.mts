import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism, homedir, totalmem } from "node:os";
import { basename, join } from "node:path";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { isJsonObject } from "../../packages/utils/src/json.ts";
import { readQueueRecords, usualSeconds } from "./load-queue.mts";
import {
  applyCommandExit,
  getPnpmCommand,
  getTypedLaunch,
  runForegroundCommand,
} from "./process.mts";
import { joinLine } from "./ticket-line.mts";

const GIGABYTE = 1024 ** 3;
// EX_TEMPFAIL: the job didn't run, and can run later or elsewhere.
const BUSY_EXIT_CODE = 75;

// A production build of the web apps peaks near 20 GB and saturates ~8 cores; more at once sends the Mac into swap.
const GIGABYTES_PER_JOB = 20;
const CORES_PER_SLOT = 8;
const MAX_JOB_CORES = 6;
const ROUND = 10;
// What a command without a history counts as: longer than three jobs in four.
const UNKNOWN_JOB_SECONDS = 120;
const STEPS_BACK_FOR_SECONDS = 1200;

const defaultDirectory = join(homedir(), ".cache", "zoonk", "queue");
export const queueDirectory = process.env.ZOONK_QUEUE_DIR ?? defaultDirectory;

const logDirectory =
  process.env.ZOONK_QUEUE_LOG_DIR ??
  (process.env.ZOONK_QUEUE_DIR ? undefined : join(homedir(), ".cache", "zoonk", "load"));

export function computeQueueSlots(
  options: { cpus?: number; memoryBytes?: number; override?: string } = {},
): number {
  const cpus = options.cpus ?? availableParallelism();
  const memoryBytes = options.memoryBytes ?? totalmem();
  const override = "override" in options ? options.override : process.env.ZOONK_QUEUE_SLOTS;
  const parsed = Number(override);

  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }

  const byMemory = Math.floor(memoryBytes / GIGABYTE / GIGABYTES_PER_JOB);
  const byCores = Math.floor(cpus / CORES_PER_SLOT);
  return Math.max(1, Math.min(byMemory, byCores));
}

export function computeJobCores(
  options: { cpus?: number; override?: string; slots?: number } = {},
): number {
  const cpus = options.cpus ?? availableParallelism();
  const slots = options.slots ?? queueSlots;
  const override = "override" in options ? options.override : process.env.ZOONK_QUEUE_CORES;
  const parsed = Number(override);

  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }

  return Math.max(1, Math.min(MAX_JOB_CORES, Math.floor(cpus / Math.max(1, slots))));
}

export const queueSlots = computeQueueSlots();
export const queueJobCores = computeJobCores({ slots: queueSlots });

export type QueueTurn = {
  environment: { ZOONK_QUEUE_CORES: string; ZOONK_QUEUE_TICKET: string };
  release: (exit?: number | null) => void;
};

type QueueEvent = {
  at: string;
  command: string;
  cores: number;
  deferred?: string;
  exit?: number | null;
  ranSec?: number;
  slots: number;
  waitedSec: number;
};

function recordQueueEvent(event: QueueEvent): void {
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

const roundTenth = (value: number) => Math.round(value * ROUND) / ROUND;

function stopForGitHub({ ahead, workflow }: { ahead: number; workflow: string }): never {
  const branch =
    spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" }).stdout?.trim() ||
    "<branch>";

  process.stderr.write(
    [
      `The machine is busy (${ahead} jobs ahead, ${queueSlots} run at once), so this whole suite runs on GitHub instead.`,
      `If a pull request is already open for ${branch}, pushing already runs this check automatically.`,
      `Otherwise commit, push and run \`gh workflow run ${workflow} --ref ${branch}\`, then follow it with \`gh run list --branch ${branch}\`.`,
      "A narrowed run (a file, a filter, a task list) still runs here.",
      "",
    ].join("\n"),
  );

  // oxlint-disable-next-line unicorn/no-process-exit -- the suite stops before it starts anything.
  process.exit(BUSY_EXIT_CODE);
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
  behind: string[];
  expected: number;
  waited: number;
}): boolean {
  return (
    waited < STEPS_BACK_FOR_SECONDS &&
    behind.some((ticket) => Number(ticket.split("-")[2] ?? Infinity) * 2 <= expected)
  );
}

/**
 * Waits until this process holds one of the first `slots` live tickets, first come first served
 * except that a long job lets short ones pass, and returns nothing when there's no turn to take (CI,
 * or already inside a queued job). Pass the turn's `environment` to the job's processes, so a queued
 * step inside it starts at once instead of waiting behind it. The turn lasts until `release` or until
 * this process exits.
 *
 * A whole suite that GitHub's `github` workflow also runs doesn't wait: on a busy machine, waiting
 * for a turn usually takes longer than GitHub's whole run, so it stops and says how to run it there.
 */
export async function waitForTurn({
  command = process.env.npm_lifecycle_event ?? basename(process.argv[1] ?? "turn"),
  github,
}: { command?: string; github?: string } = {}): Promise<QueueTurn | undefined> {
  if (process.env.CI || process.env.ZOONK_QUEUE_TICKET) {
    return undefined;
  }

  const expected = expectedSeconds(command);
  const line = joinLine({ directory: queueDirectory, label: String(expected) });

  const state: { grantedAt?: number; released: boolean; waited: number } = {
    released: false,
    waited: 0,
  };

  function release(exit?: number | null): void {
    if (state.released) {
      return;
    }

    state.released = true;
    line.leave();
    process.off("exit", onExit);

    if (state.grantedAt !== undefined) {
      const defaultExit = typeof process.exitCode === "number" ? process.exitCode : 0;

      recordQueueEvent({
        at: new Date().toISOString(),
        command,
        cores: queueJobCores,
        exit: exit ?? defaultExit,
        ranSec: roundTenth((performance.now() - state.grantedAt) / 1000),
        slots: queueSlots,
        waitedSec: roundTenth(state.waited),
      });
    }
  }

  function onExit(): void {
    release();
  }

  process.once("exit", onExit);
  const ahead = line.getAhead()?.length ?? 0;

  if (github && ahead >= queueSlots) {
    recordQueueEvent({
      at: new Date().toISOString(),
      command,
      cores: queueJobCores,
      deferred: github,
      exit: BUSY_EXIT_CODE,
      slots: queueSlots,
      waitedSec: 0,
    });

    release();
    stopForGitHub({ ahead, workflow: github });
  }

  if (ahead >= queueSlots) {
    process.stderr.write(`Waiting for a turn: ${ahead} jobs ahead, ${queueSlots} run at once.\n`);
  }

  state.waited = await line.waitSeconds(
    (tickets) => tickets.length < queueSlots,
    ({ behind, waited }) => letsShorterJobPass({ behind, expected, waited }),
  );

  state.grantedAt = performance.now();

  return {
    environment: { ZOONK_QUEUE_CORES: String(queueJobCores), ZOONK_QUEUE_TICKET: line.ticket },
    release,
  };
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

    turn?.release(result.code);
    applyCommandExit(result);
  }
}

if (import.meta.main) {
  await runQueue();
}
