import { spawnSync } from "node:child_process";
import { readdirSync, realpathSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const LAUNCHER_EXIT_MS = 60_000;
const SERVICE_EXIT_MS = 15_000;
const POLL_MS = 250;

type ProcessCommands = ReadonlyMap<number, string>;

function processRows({ args, command }: { args: string[]; command: string }): string[] {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: Infinity });

  if (result.error) {
    throw result.error;
  }

  const output = result.stdout.trim();

  // Both exit 1, silently, when one of the processes or paths they were given matched nothing.
  const someUnmatched = result.status === 1 && !result.stderr.trim();

  if (result.status !== 0 && !someUnmatched) {
    throw new Error(`${command} failed: ${result.stderr.trim() || result.signal || result.status}`);
  }

  return output ? output.split("\n") : [];
}

function readCommands(pids: number[]): ProcessCommands {
  if (pids.length === 0) {
    return new Map();
  }

  const rows = processRows({
    args: ["-ww", "-o", "pid=,command=", "-p", pids.join(",")],
    command: "ps",
  });

  return new Map(
    rows.flatMap((line) => {
      const match = /^(?<pid>\d+)\s+(?<command>.*)$/u.exec(line.trim())?.groups;
      return match ? [[Number(match.pid), match.command ?? ""]] : [];
    }),
  );
}

function readParents(): Map<number, number> {
  return new Map(
    processRows({ args: ["-axo", "pid=,ppid="], command: "ps" }).map((line) => {
      const [pid, parent] = line.trim().split(/\s+/u);
      return [Number(pid), Number(parent)];
    }),
  );
}

const STACK_LAUNCHER = /^(?:\S*\/)?node\s+scripts\/dev\/start\.mts(?:\s|$)/u;
const SERVICE_LAUNCHER = /^(?:\S*\/)?node\s+(?:\.\.\/\.\.\/)?scripts\/dev\/run-service\.mts\s/u;
const SERVICE = /\bnext(?:-server)?\b|\bvite\b|\brun-service\.mts\b/u;

/**
 * This checkout's launchers: each `pnpm dev` or `pnpm start` (`start.mts`, run from the root) and
 * each service run on its own (`run-service.mts`, run from its app, as `pnpm --filter <app> dev`
 * does). A stack's own services stop with it, so they aren't launchers.
 */
export function findStack({
  appPids = listAppPids,
  checkout,
  commands = readCommands,
  parents = readParents,
  rootPids = listRootPids,
}: {
  appPids?: (checkout: string) => number[];
  checkout: string;
  commands?: (pids: number[]) => ProcessCommands;
  parents?: () => ReadonlyMap<number, number>;
  rootPids?: (checkout: string) => number[];
}) {
  const stacks = new Set(
    [...commands(rootPids(checkout))].flatMap(([pid, command]) =>
      STACK_LAUNCHER.test(command) ? [pid] : [],
    ),
  );

  const serviceRuns = [...commands(appPids(checkout))].flatMap(([pid, command]) =>
    SERVICE_LAUNCHER.test(command) ? [pid] : [],
  );

  if (stacks.size === 0 && serviceRuns.length === 0) {
    return { launchers: [], services: [] };
  }

  const table = parents();

  const descends = (
    pid: number,
    ancestors: ReadonlySet<number>,
    seen = new Set<number>(),
  ): boolean => {
    const parent = table.get(pid);

    return (
      parent !== undefined &&
      parent > 0 &&
      !seen.has(pid) &&
      (ancestors.has(parent) || descends(parent, ancestors, seen.add(pid)))
    );
  };

  const launchers = new Set([...stacks, ...serviceRuns.filter((pid) => !descends(pid, stacks))]);

  const descendants = [...table.keys()].filter(
    (pid) => !launchers.has(pid) && descends(pid, launchers),
  );

  const services = [...commands(descendants)].flatMap(([pid, command]) =>
    SERVICE.test(command) ? [pid] : [],
  );

  return { launchers: [...launchers], services };
}

function listWorkingIn(directories: string[]): number[] {
  if (directories.length === 0) {
    return [];
  }

  return processRows({
    args: ["-t", "-a", "-d", "cwd", "-u", userInfo().username, "--", ...directories],
    command: "lsof",
  }).map(Number);
}

function listRootPids(checkout: string): number[] {
  return listWorkingIn([checkout]);
}

/** Only the apps' own folders: another checkout can sit inside this one (`.claude/worktrees`, even `apps/<folder>`). */
function listAppPids(checkout: string): number[] {
  return listWorkingIn(
    readdirSync(join(checkout, "apps"), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? [join(checkout, "apps", entry.name)] : [],
    ),
  );
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitForExit(pids: number[], deadline: number): Promise<number[]> {
  const running = pids.filter((pid) => isRunning(pid));

  if (running.length === 0 || Date.now() >= deadline) {
    return running;
  }

  await sleep(POLL_MS);
  return waitForExit(running, deadline);
}

async function stop(checkout: string): Promise<void> {
  const { launchers, services } = findStack({ checkout });

  if (launchers.length === 0) {
    process.stdout.write(`No dev server runs in ${checkout}.\n`);
    return;
  }

  for (const pid of launchers) {
    try {
      process.kill(pid, "SIGTERM");
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) {
        throw error;
      }
    }
  }

  const launchersLeft = await waitForExit(launchers, Date.now() + LAUNCHER_EXIT_MS);

  // Each service stops on its own within seconds of its launcher; see `stop-with-launcher.mts`.
  const servicesLeft = await waitForExit(services, Date.now() + SERVICE_EXIT_MS);

  const left = [...launchersLeft, ...servicesLeft];

  if (left.length > 0) {
    process.stderr.write(
      `Still running after the stop signal: ${left.join(", ")}. Check them with \`ps -p ${left.join(",")}\` and stop them with \`kill ${left.join(" ")}\`.\n`,
    );

    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `Stopped the dev servers in ${checkout} (${launchers.length} launchers, ${services.length} app processes).\n`,
  );
}

if (import.meta.main) {
  await stop(realpathSync(`${import.meta.dirname}/../..`));
}
