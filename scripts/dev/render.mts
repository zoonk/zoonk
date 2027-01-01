import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../packages/utils/src/json.ts";
import { isHeldByRelease, queueDirectory } from "./lines.mts";
import { readProcesses } from "./load-machine.mts";
import { applyCommandExit, getTypedLaunch, runForegroundCommand } from "./process.mts";
import { type Ticket, joinLine } from "./ticket-line.mts";

// Three of a task's renders side by side finish sooner than one after another. Renders of two tasks
// at once hang the GPU, which freezes a render or leaves a wrong picture that looks complete.
const RENDERS_AT_ONCE = 3;

const GPU_ERROR = "IOGPUCommandBufferCallbackError";
const ERROR_ARRIVES_MS = 1000;

/** One checkout is one task. A render started outside a checkout names its own. */
function getTask(): string {
  const name = process.env.ZOONK_RENDER_TASK ?? resolve(import.meta.dirname, "../..");
  return createHash("sha256").update(name).digest("hex").slice(0, 12);
}

function canRender({ ahead, task }: { ahead: Ticket[]; task: string }): boolean {
  return ahead.length < RENDERS_AT_ONCE && ahead.every(({ name }) => name.endsWith(`-${task}`));
}

/** The process macOS says lost its GPU work, from a line of `log stream --style ndjson`. */
function readGpuError(line: string): { at: string; pid: number } | undefined {
  if (!line.startsWith("{")) {
    return undefined;
  }

  const event: unknown = JSON.parse(line);

  return isJsonObject(event) &&
    typeof event.processID === "number" &&
    typeof event.timestamp === "string"
    ? { at: /\d+:\d+:\d+/u.exec(event.timestamp)?.[0] ?? event.timestamp, pid: event.processID }
    : undefined;
}

function listDescendants(root: number): number[] {
  const parents = new Map(readProcesses()?.map(({ pid, ppid }) => [pid, ppid]));

  const descends = (pid: number): boolean => {
    const parent = parents.get(pid);
    return parent !== undefined && parent > 1 && (parent === root || descends(parent));
  };

  return [...parents.keys()].filter((pid) => descends(pid));
}

function stopProcess(pid: number): void {
  try {
    process.kill(pid, "SIGKILL");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) {
      throw error;
    }
  }
}

/** Blender carries on after the GPU drops its work: it waits for it forever, or saves a wrong picture. */
function stopOnGpuError() {
  const log = spawn(
    "/usr/bin/log",
    ["stream", "--style", "ndjson", "--predicate", `eventMessage CONTAINS "${GPU_ERROR}"`],
    { stdio: ["ignore", "pipe", "ignore"] },
  );

  const state: { failed: boolean; renderer?: number } = { failed: false };

  createInterface({ input: log.stdout }).on("line", (line) => {
    const error = readGpuError(line);

    if (!error || state.failed) {
      return;
    }

    const processes = listDescendants(process.pid);

    if (error.pid !== state.renderer && !processes.includes(error.pid)) {
      return;
    }

    state.failed = true;

    process.stderr.write(
      `The GPU dropped this render's work at ${error.at}, so the render was stopped. Pictures it saved from then on can be wrong even when they look complete: render them again.\n`,
    );

    for (const pid of processes.filter((running) => running !== log.pid)) {
      stopProcess(pid);
    }
  });

  return {
    /** A renderer can save its wrong picture and exit before its error arrives. */
    async failed(): Promise<boolean> {
      await sleep(ERROR_ARRIVES_MS);
      return state.failed;
    },
    follow(pid: number): void {
      state.renderer = pid;
    },
    stop(): void {
      log.kill();
    },
  };
}

async function runRender(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);

  if (!command) {
    throw new Error("Say what to render: `pnpm dev:render blender --background …`.");
  }

  const { currentDirectory, environment } = getTypedLaunch("dev:render");

  if (process.env.ZOONK_RENDER_TICKET) {
    applyCommandExit(await runForegroundCommand({ args, command, currentDirectory, environment }));
    return;
  }

  const task = getTask();
  const line = joinLine({ directory: `${queueDirectory}-renders`, label: task });
  process.once("exit", () => line.leave());

  if (isHeldByRelease()) {
    process.stderr.write("Waiting: a release goes first on this machine.\n");
  } else if (!canRender({ ahead: line.getAhead() ?? [], task })) {
    process.stderr.write("Waiting for a turn: other renders are on the GPU.\n");
  }

  await line.waitSeconds(({ ahead }) => !isHeldByRelease() && canRender({ ahead, task }));
  const watch = process.platform === "darwin" ? stopOnGpuError() : undefined;

  try {
    const result = await runForegroundCommand({
      args,
      command,
      currentDirectory,
      environment: { ...environment, ZOONK_RENDER_TICKET: line.ticket },
      onStart: (pid) => watch?.follow(pid),
    });

    line.leave();
    applyCommandExit((await watch?.failed()) ? { code: 1, signal: null } : result);
  } finally {
    watch?.stop();
  }
}

if (import.meta.main) {
  await runRender();
}
