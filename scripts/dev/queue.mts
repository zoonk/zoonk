import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, homedir, totalmem } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../packages/utils/src/json.ts";
import { isProcessRunning } from "../../packages/utils/src/process.ts";
import { applyCommandExit, getPnpmCommand, runForegroundCommand } from "./process.mts";

const HEARTBEAT_MS = 2000;
// A running process whose ticket went this long without a heartbeat reused a finished job's PID.
const ABANDONED_TICKET_MS = 600_000;
const GIGABYTE = 1024 ** 3;
// EX_TEMPFAIL: the job didn't run, and can run later or elsewhere.
const BUSY_EXIT_CODE = 75;

// A production build of the web apps peaks near 20 GB and saturates ~8 cores; more at once sends the Mac into swap.
const GIGABYTES_PER_JOB = 20;
const CORES_PER_SLOT = 8;
const MAX_JOB_CORES = 6;
const ROUND = 10;

const defaultDirectory = join(homedir(), ".cache", "zoonk", "queue");
const directory = process.env.ZOONK_QUEUE_DIR ?? defaultDirectory;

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

type Ticket = { createdAt: number; name: string };

function readLiveTicket({ name, now }: { name: string; now: number }): Ticket | undefined {
  const stats = statSync(join(directory, name), { throwIfNoEntry: false });
  const pid = Number(name.split("-")[1]);

  if (!stats || now - stats.mtimeMs > ABANDONED_TICKET_MS || !isProcessRunning(pid)) {
    return undefined;
  }

  return { createdAt: stats.birthtimeMs, name };
}

/** Ordered by when each ticket appeared, so a job joins the line the moment others can see it. */
function getLiveTickets(): string[] {
  const now = Date.now();
  const names = readdirSync(directory);
  const live = names.flatMap((name) => readLiveTicket({ name, now }) ?? []);

  for (const name of names.filter((ticket) => !live.some((alive) => alive.name === ticket))) {
    rmSync(join(directory, name), { force: true });
  }

  return live
    .toSorted(
      (first, second) =>
        first.createdAt - second.createdAt || first.name.localeCompare(second.name),
    )
    .map((ticket) => ticket.name);
}

function getPosition({ path, ticket }: { path: string; ticket: string }): number {
  if (!existsSync(path)) {
    writeFileSync(path, "");
  }

  return getLiveTickets().indexOf(ticket);
}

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

/**
 * Waits until this process holds one of the first `slots` live tickets, first come first served,
 * and returns nothing when there's no turn to take (CI, or already inside a queued job). Pass the
 * turn's `environment` to the job's processes, so a queued step inside it starts at once instead of
 * waiting behind it. The turn lasts until `release` or until this process exits.
 *
 * A whole suite that GitHub's `github` workflow also runs doesn't wait: on a busy machine, waiting
 * for a turn usually takes longer than GitHub's whole run, so it stops and says how to run it there.
 */
export async function waitForTurn({
  command = process.env.npm_lifecycle_event ?? "turn",
  github,
}: { command?: string; github?: string } = {}): Promise<QueueTurn | undefined> {
  if (process.env.CI || process.env.ZOONK_QUEUE_TICKET) {
    return undefined;
  }

  mkdirSync(directory, { recursive: true });
  const ticket = `${Date.now()}-${process.pid}`;
  const path = join(directory, ticket);
  writeFileSync(path, "");

  const heartbeat = setInterval(() => writeFileSync(path, ""), HEARTBEAT_MS);
  heartbeat.unref();

  const state: { grantedAt?: number; released: boolean; waited: number } = {
    released: false,
    waited: 0,
  };

  function release(exit?: number | null): void {
    if (state.released) {
      return;
    }

    state.released = true;
    clearInterval(heartbeat);
    rmSync(path, { force: true });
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
  const started = performance.now();
  let ahead = getPosition({ path, ticket });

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

  while (ahead < 0 || ahead >= queueSlots) {
    // oxlint-disable-next-line no-await-in-loop -- polls until a slot frees up
    await sleep(HEARTBEAT_MS);
    ahead = getPosition({ path, ticket });
  }

  state.grantedAt = performance.now();
  state.waited = (state.grantedAt - started) / 1000;

  if (state.waited > 1) {
    process.stderr.write(`Got a turn after ${state.waited.toFixed(0)}s.\n`);
  }

  return {
    environment: { ZOONK_QUEUE_CORES: String(queueJobCores), ZOONK_QUEUE_TICKET: ticket },
    release,
  };
}

/** `pnpm -w dev:queue` runs from the root, so the queued command goes back to where it was typed. */
function getQueuedCommandDirectory(environment: NodeJS.ProcessEnv, cwd: string): string {
  return environment.npm_lifecycle_event === "dev:queue" && environment.INIT_CWD
    ? environment.INIT_CWD
    : cwd;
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
    // These say how this queue was launched, so a queued step inside the job (a Makefile's) can't
    // mistake them for its own launch and run from this one's folder.
    const { INIT_CWD: _initCwd, npm_lifecycle_event: _event, ...environment } = process.env;

    const result = await runForegroundCommand({
      args: [...pnpm.args, "exec", command, ...args],
      command: pnpm.command,
      currentDirectory: getQueuedCommandDirectory(process.env, process.cwd()),
      environment: { ...environment, ...turn?.environment },
    });

    turn?.release(result.code);
    applyCommandExit(result);
  }
}

if (import.meta.main) {
  await runQueue();
}
