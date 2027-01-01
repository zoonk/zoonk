import { isHeldByRelease, queueDirectory, serverDirectory } from "./lines.mts";
import { readFootprints, readProcesses } from "./load-machine.mts";
import { type ProcessSample } from "./load-sample.mts";
import { memoryFor, watchRoom } from "./room.mts";
import {
  type Place,
  type Ticket,
  getNeighbors,
  joinLine,
  labelOf,
  readLine,
} from "./ticket-line.mts";

/** These start however full the machine is, so work never stops behind somebody else's build. */
const ALWAYS = 2;
// What a stack's servers come to hold: a dev server keeps every page it compiled.
const DEVELOPMENT_GB = 6;
const PRODUCTION_GB = 1;

const CHECK_MS = 60_000;
const UNUSED_CHECKS = 10;
const UNUSED_CPU_MS = 1000;

const sizeOf = (ticket: Ticket) => labelOf(ticket) ?? DEVELOPMENT_GB;

/** Adds up `valueOf` for a process and everything it started. */
function sumTree({
  processes,
  root,
  valueOf,
}: {
  processes: ProcessSample[];
  root: number;
  valueOf: (process: ProcessSample) => number;
}): number {
  const children = Map.groupBy(processes, ({ ppid }) => ppid);

  const sum = (pid: number): number =>
    (children.get(pid) ?? []).reduce((total, child) => total + valueOf(child) + sum(child.pid), 0);

  return sum(root);
}

/** What the running stacks will still take: they start small and grow as their pages are opened. */
export function readStacksGrowthGb(): number {
  const stacks = readLine(serverDirectory).filter(({ startedAt }) => startedAt);

  if (stacks.length === 0) {
    return 0;
  }

  const footprints = readFootprints();
  const processes = readProcesses() ?? [];

  return stacks.reduce((total, stack) => {
    const heldGb = sumTree({
      processes,
      root: stack.pid,
      valueOf: ({ pid }) => footprints?.get(pid) ?? 0,
    });

    return total + Math.max(0, sizeOf(stack) - heldGb);
  }, 0);
}

type ServerPlace = {
  environment: { ZOONK_QUEUE_SERVER_PLACE: string };
  leave: () => void;
  /**
   * Calls `onUnused` once this stack has done nothing for ten minutes while another one waits. Start
   * it once the stack serves: one waiting for its build looks unused.
   */
  watch: (onUnused: () => void) => void;
};

/**
 * Servers have a line of their own because they never finish: in the line for heavy jobs, a few open
 * stacks would keep every build waiting. One started inside a queued job, or for a release, counts but
 * never waits, since others wait for the turn it already holds. Returns nothing when its launcher
 * holds the place, as `pr:prove` does; pass that launcher's `environment` on for it.
 */
export async function waitForServerPlace({
  production = false,
}: { production?: boolean } = {}): Promise<ServerPlace | undefined> {
  if (process.env.CI || process.env.ZOONK_QUEUE_SERVER_PLACE) {
    return undefined;
  }

  const gigabytes = production ? PRODUCTION_GB : DEVELOPMENT_GB;
  const goesFirst = Boolean(process.env.ZOONK_QUEUE_TICKET);
  const line = joinLine({ directory: serverDirectory, label: String(gigabytes) });
  const fits = watchRoom(gigabytes);
  const leave = () => line.leave();
  process.once("exit", leave);

  function canStart(place: Place): boolean {
    if (goesFirst || isHeldByRelease()) {
      return goesFirst;
    }

    const neighbors = getNeighbors({ always: ALWAYS, place });

    const jobs = readLine(queueDirectory);
    // The next job in line goes first, so a job and a stack never take the same free memory at once.
    const nextJob = jobs.find(({ startedAt }) => startedAt === false);

    const jobsBefore = jobs
      .filter((job) => job.startedAt || job === nextJob)
      .map((job) => ({
        gigabytes: memoryFor(labelOf(job) ?? Infinity),
        startedAt: job.startedAt || Date.now(),
      }));

    const goBefore = neighbors
      .filter(({ startedAt }) => !startedAt)
      .map((stack) => ({ gigabytes: sizeOf(stack), startedAt: Date.now() }));

    return (
      neighbors.length < ALWAYS ||
      fits({ growthGb: readStacksGrowthGb, running: [...jobsBefore, ...goBefore] })
    );
  }

  if (isHeldByRelease()) {
    process.stderr.write("Waiting: a release goes first on this machine.\n");
  } else if (!goesFirst && (line.getAhead()?.length ?? 0) >= ALWAYS) {
    process.stderr.write(
      "Starting once the machine has memory for these servers. If that takes long, another stack makes room when it stops, or after ten minutes without use.\n",
    );
  }

  await line.waitSeconds(canStart);

  function watch(onUnused: () => void): void {
    if (goesFirst) {
      return;
    }

    const readings: number[] = [];

    const timer = setInterval(() => {
      const processes = readProcesses();

      if (!processes) {
        return;
      }

      readings.push(sumTree({ processes, root: process.pid, valueOf: ({ cpuMs }) => cpuMs }));
      const [before, now] = [readings.at(-1 - UNUSED_CHECKS), readings.at(-1)];

      if (
        before !== undefined &&
        now !== undefined &&
        Math.abs(now - before) < UNUSED_CPU_MS &&
        !isHeldByRelease() &&
        line.isSomeoneWaiting()
      ) {
        clearInterval(timer);
        onUnused();
      }
    }, CHECK_MS);

    timer.unref();
  }

  return { environment: { ZOONK_QUEUE_SERVER_PLACE: line.ticket }, leave, watch };
}
