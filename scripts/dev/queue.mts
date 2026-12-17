import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, totalmem } from "node:os";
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

// A production build of the web apps peaks near 20 GB; more at once sends the Mac into swap.
const GIGABYTES_PER_JOB = 20;

const directory = process.env.ZOONK_QUEUE_DIR ?? join(homedir(), ".cache", "zoonk", "queue");

export const queueSlots =
  Number(process.env.ZOONK_QUEUE_SLOTS) ||
  Math.max(1, Math.floor(totalmem() / GIGABYTE / GIGABYTES_PER_JOB));

export type QueueTurn = { environment: { ZOONK_QUEUE_TICKET: string }; release: () => void };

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
      `Commit, push and run \`gh workflow run ${workflow} --ref ${branch}\`, then follow it with \`gh run list --branch ${branch}\`.`,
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
export async function waitForTurn({ github }: { github?: string } = {}): Promise<
  QueueTurn | undefined
> {
  if (process.env.CI || process.env.ZOONK_QUEUE_TICKET) {
    return undefined;
  }

  mkdirSync(directory, { recursive: true });
  const ticket = `${Date.now()}-${process.pid}`;
  const path = join(directory, ticket);
  writeFileSync(path, "");

  const heartbeat = setInterval(() => writeFileSync(path, ""), HEARTBEAT_MS);
  heartbeat.unref();

  function release(): void {
    clearInterval(heartbeat);
    rmSync(path, { force: true });
    process.off("exit", release);
  }

  process.once("exit", release);
  const started = performance.now();
  let ahead = getPosition({ path, ticket });

  if (github && ahead >= queueSlots) {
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

  const waited = (performance.now() - started) / 1000;

  if (waited > 1) {
    process.stderr.write(`Got a turn after ${waited.toFixed(0)}s.\n`);
  }

  return { environment: { ZOONK_QUEUE_TICKET: ticket }, release };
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

  const turn = await waitForTurn({ github });

  if (command) {
    const pnpm = getPnpmCommand(process.env);
    // These say how this queue was launched, so a queued step inside the job (a Makefile's) can't
    // mistake them for its own launch and run from this one's folder.
    const { INIT_CWD: _initCwd, npm_lifecycle_event: _event, ...environment } = process.env;

    applyCommandExit(
      await runForegroundCommand({
        args: [...pnpm.args, "exec", command, ...args],
        command: pnpm.command,
        currentDirectory: getQueuedCommandDirectory(process.env, process.cwd()),
        environment: { ...environment, ...turn?.environment },
      }),
    );
  }
}

if (import.meta.main) {
  await runQueue();
}
