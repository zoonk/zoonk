import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { isInside, listProcessDirectories } from "../worktree/cleanup.mts";

const LAUNCHER_EXIT_MS = 60_000;
const SERVICE_EXIT_MS = 15_000;
const POLL_MS = 250;

type RunningProcess = { command: string; directory: string; pid: number };

/**
 * A checkout's stack is the `start.mts` launcher running at its root, which `pnpm dev`, `pnpm start`
 * and their variants run, and the app servers running in its `apps/` folders. pnpm's `sh -c`
 * wrapper ignores signals, so the launcher is the process to stop.
 */
export function findStack({
  checkout,
  processes,
}: {
  checkout: string;
  processes: RunningProcess[];
}) {
  return {
    launchers: processes.filter(
      ({ command, directory }) =>
        directory === checkout && /(?:^|\/)node\s+scripts\/dev\/start\.mts\b/u.test(command),
    ),
    services: processes.filter(
      ({ command, directory }) =>
        isInside({ directories: [`${checkout}/apps`], path: directory }) &&
        /\bnext(?:-server)?\b|\bvite\b|\brun-service\.mts\b/u.test(command),
    ),
  };
}

async function listProcesses(): Promise<RunningProcess[]> {
  const commands = new Map(
    execFileSync("ps", ["-axo", "pid=,command="], { encoding: "utf8" })
      .split("\n")
      .map((line) => /^(?<pid>\d+)\s+(?<command>.*)$/u.exec(line.trim())?.groups)
      .filter((groups) => groups !== undefined)
      .map(({ command, pid }) => [Number(pid), command ?? ""] as const),
  );

  const directories = await listProcessDirectories();

  return directories.flatMap(({ directory, pid }) => {
    const command = commands.get(pid);
    return command === undefined || pid === process.pid ? [] : [{ command, directory, pid }];
  });
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitForExit(pids: number[], timeoutMs: number): Promise<number[]> {
  const deadline = Date.now() + timeoutMs;

  while (pids.some((pid) => isRunning(pid)) && Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- each check waits for the processes to exit since the last
    await sleep(POLL_MS);
  }

  return pids.filter((pid) => isRunning(pid));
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
    LAUNCHER_EXIT_MS,
  );

  // Each service stops on its own within seconds of its launcher; see `stop-with-launcher.mts`.
  const servicesLeft = await waitForExit(
    services.map(({ pid }) => pid),
    SERVICE_EXIT_MS,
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
