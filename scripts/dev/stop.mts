import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { userInfo } from "node:os";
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
  const noMatches = result.status === 1 && !output && !result.stderr.trim();

  if (result.status !== 0 && !noMatches) {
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

export function findStack({
  checkout,
  commands = readCommands,
  parents = readParents,
  rootPids = listRootPids,
}: {
  checkout: string;
  commands?: (pids: number[]) => ProcessCommands;
  parents?: () => ReadonlyMap<number, number>;
  rootPids?: (checkout: string) => number[];
}) {
  const launchers = new Set(
    [...commands(rootPids(checkout))].flatMap(([pid, command]) =>
      /^(?:\S*\/)?node\s+scripts\/dev\/start\.mts(?:\s|$)/u.test(command) ? [pid] : [],
    ),
  );

  if (launchers.size === 0) {
    return { launchers: [], services: [] };
  }

  const table = parents();

  const descends = (pid: number, seen = new Set<number>()): boolean => {
    const parent = table.get(pid);

    return (
      parent !== undefined &&
      parent > 0 &&
      !seen.has(pid) &&
      (launchers.has(parent) || descends(parent, seen.add(pid)))
    );
  };

  const descendants = [...table.keys()].filter((pid) => !launchers.has(pid) && descends(pid));

  const services = [...commands(descendants)].flatMap(([pid, command]) =>
    /\bnext(?:-server)?\b|\bvite\b|\brun-service\.mts\b/u.test(command) ? [pid] : [],
  );

  return { launchers: [...launchers], services };
}

function listRootPids(checkout: string): number[] {
  return processRows({
    args: ["-t", "-a", "-d", "cwd", "-u", userInfo().username, "--", checkout],
    command: "lsof",
  }).map(Number);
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
    process.stdout.write(`No pnpm dev or pnpm start runs in ${checkout}.\n`);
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
    `Stopped the stack in ${checkout} (${launchers.length} launcher, ${services.length} app processes).\n`,
  );
}

if (import.meta.main) {
  await stop(realpathSync(`${import.meta.dirname}/../..`));
}
