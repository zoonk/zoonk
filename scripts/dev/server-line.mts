import { totalmem } from "node:os";
import { readProcesses } from "./load-machine.mts";
import { type ProcessSample } from "./load-sample.mts";
import { isReleaseFirst, queueDirectory } from "./queue.mts";
import { watchRoom } from "./room.mts";
import { type Place, getNeighbors, joinLine } from "./ticket-line.mts";

const GIGABYTE = 1024 ** 3;
// Leaves more than half of the memory to builds, devices and agents.
const GIGABYTES_PER_STACK = 10;
const CHECK_MS = 60_000;
const QUIET_CPU_MS = 3000;
const QUIET_CHECKS = 10;

const mostStacks =
  Number(process.env.ZOONK_QUEUE_STACKS) ||
  Math.max(1, Math.floor(totalmem() / GIGABYTE / GIGABYTES_PER_STACK));

/** These start however full the machine is, so work never stops behind somebody else's build. */
const alwaysStacks = Math.min(2, mostStacks);

/** The CPU time used so far by a process and everything it started. */
function readTreeCpuMs(processes: ProcessSample[], root: number): number {
  const children = Map.groupBy(processes, ({ ppid }) => ppid);

  const sum = (pid: number): number =>
    (children.get(pid) ?? []).reduce((total, child) => total + child.cpuMs + sum(child.pid), 0);

  return sum(root);
}

type ServerPlace = {
  leave: () => void;
  /**
   * Calls `onStepAside` once nobody has used this stack for ten minutes while another one waits. Start
   * it once the stack serves: one waiting for its build looks unused.
   */
  watch: (onStepAside: () => void) => void;
};

/**
 * Servers have a line of their own because they never finish: in the line for heavy jobs, a few open
 * stacks would keep every build waiting. A stack started inside a queued job, or for a release, counts
 * but never waits: it already holds a turn that others wait for.
 */
export async function waitForServerPlace(): Promise<ServerPlace | undefined> {
  if (process.env.CI) {
    return undefined;
  }

  const goesFirst = Boolean(process.env.ZOONK_QUEUE_TICKET);
  const line = joinLine({ directory: `${queueDirectory}-servers` });
  const leave = () => line.leave();
  const fits = watchRoom(Infinity);
  process.once("exit", leave);

  function canStart(place: Place): boolean {
    if (goesFirst || isReleaseFirst()) {
      return goesFirst;
    }

    const neighbors = getNeighbors({ always: alwaysStacks, place });

    const running = neighbors.map(({ startedAt }) => ({
      startedAt: startedAt || Date.now(),
      usualSeconds: Infinity,
    }));

    return neighbors.length < alwaysStacks || (neighbors.length < mostStacks && fits(running));
  }

  if (!goesFirst && (isReleaseFirst() || (line.getAhead()?.length ?? 0) >= alwaysStacks)) {
    process.stderr.write(
      isReleaseFirst()
        ? "Waiting: a release goes first on this machine.\n"
        : `Waiting for room: at most ${mostStacks} server stacks run at once, fewer while memory is short. This one starts when another stops or ten minutes after nobody uses one.\n`,
    );
  }

  await line.waitSeconds(canStart);

  function watch(onStepAside: () => void): void {
    if (goesFirst) {
      return;
    }

    const state = { cpuMs: 0, quiet: 0 };

    const timer = setInterval(() => {
      const processes = readProcesses();

      if (!processes) {
        return;
      }

      const cpuMs = readTreeCpuMs(processes, process.pid);
      state.quiet = Math.abs(cpuMs - state.cpuMs) < QUIET_CPU_MS ? state.quiet + 1 : 0;
      state.cpuMs = cpuMs;

      if (state.quiet >= QUIET_CHECKS && line.isSomeoneWaiting()) {
        clearInterval(timer);
        onStepAside();
      }
    }, CHECK_MS);

    timer.unref();
  }

  return { leave, watch };
}
