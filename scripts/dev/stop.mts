import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { listProcessDirectories } from "../worktree/cleanup.mts";

const LAUNCHER_EXIT_MS = 60_000;
const SERVICE_EXIT_MS = 15_000;
const POLL_MS = 250;

type RunningProcess = { command: string; directory: string; parent: number; pid: number };

/**
 * A checkout's stack is the `start.mts` launcher running at its root, which `pnpm dev`, `pnpm start`
 * and their variants run, and the app servers it started. pnpm's `sh -c` wrapper ignores signals,
 * so the launcher is the process to stop. An app server another command started in the same
 * checkout, such as a `next build` for E2E, isn't part of it.
 */
export function findStack({
  checkout,
  processes,
}: {
  checkout: string;
  processes: RunningProcess[];
}) {
  const launchers = processes.filter(
    ({ command, directory }) =>
      directory === checkout && /(?:^|\/)node\s+scripts\/dev\/start\.mts\b/u.test(command),
  );

  const parents = new Map(processes.map(({ parent, pid }) => [pid, parent]));
  const launcherPids = new Set(launchers.map(({ pid }) => pid));

  const descends = (pid: number, seen = new Set<number>()): boolean => {
    const parent = parents.get(pid);

    if (parent === undefined || seen.has(pid)) {
      return false;
    }

    return launcherPids.has(parent) || descends(parent, seen.add(pid));
  };

  return {
    launchers,
    services: processes.filter(
      ({ command, pid }) =>
        /\bnext(?:-server)?\b|\bvite\b|\brun-service\.mts\b/u.test(command) && descends(pid),
    ),
  };
}

async function listProcesses(): Promise<RunningProcess[]> {
  const table = new Map(
    execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" })
      .split("\n")
      .map((line) => /^(?<pid>\d+)\s+(?<parent>\d+)\s+(?<command>.*)$/u.exec(line.trim())?.groups)
      .filter((groups) => groups !== undefined)
      .map(
        ({ command, parent, pid }) =>
          [Number(pid), { command: command ?? "", parent: Number(parent) }] as const,
      ),
  );

  const listed = await listProcessDirectories();
  const directories = new Map(listed.map(({ directory, pid }) => [pid, directory]));

  return [...table]
    .filter(([pid]) => pid !== process.pid)
    .map(([pid, row]) => ({ ...row, directory: directories.get(pid) ?? "", pid }));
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
  const { launchers, services } = findStack({ checkout, processes: await listProcesses() });

  if (launchers.length === 0) {
    process.stdout.write(`No pnpm dev or pnpm start runs in ${checkout}.\n`);
    return;
  }

  for (const { pid } of launchers) {
    process.kill(pid, "SIGTERM");
  }

  const launchersLeft = await waitForExit(
    launchers.map(({ pid }) => pid),
    Date.now() + LAUNCHER_EXIT_MS,
  );

  // Each service stops on its own within seconds of its launcher; see `stop-with-launcher.mts`.
  const servicesLeft = await waitForExit(
    services.map(({ pid }) => pid),
    Date.now() + SERVICE_EXIT_MS,
  );

  const left = [...launchersLeft, ...servicesLeft];

  if (left.length > 0) {
    process.stderr.write(
      `Still running after the stop signal: ${left.join(", ")}. Check them with \`ps -p ${left.join(",")}\` and stop them with \`kill ${left.join(" ")}\`.\n`,
    );

    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `Stopped the stack in ${checkout} (${launchers.length} launcher, ${services.length} app processes).\n`,
  );
}

if (import.meta.main) {
  await stop(realpathSync(`${import.meta.dirname}/../..`));
}
