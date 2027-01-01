import {
  closeSync,
  constants,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isProcessRunning } from "../../packages/utils/src/process.ts";

const HEARTBEAT_MS = 2000;
// A running process whose ticket went this long without a heartbeat reused a finished job's PID.
const ABANDONED_TICKET_MS = 600_000;

const WAITING = "waiting";

export type Ticket = {
  createdAt: number;
  name: string;
  pid: number;
  /** When its job started, false while it waits. A checkout older than this doesn't say. */
  startedAt?: number | false;
};

/** The number that ends a ticket's name, where its line keeps one. */
export function labelOf({ name }: Ticket): number | undefined {
  return Number(name.split("-")[2]) || undefined;
}

export type Place = { ahead: Ticket[]; behind: Ticket[] };

function readStart(path: string): Ticket["startedAt"] {
  try {
    const text = readFileSync(path, "utf8");
    return text === WAITING ? false : Number(text) || undefined;
  } catch {
    // The job left between the listing and this read.
    return undefined;
  }
}

function readLiveTicket({
  directory,
  name,
  now,
}: {
  directory: string;
  name: string;
  now: number;
}): Ticket | undefined {
  const path = join(directory, name);
  const stats = statSync(path, { throwIfNoEntry: false });
  const pid = Number(name.split("-")[1]);

  if (!stats || now - stats.mtimeMs > ABANDONED_TICKET_MS || !isProcessRunning(pid)) {
    return undefined;
  }

  return { createdAt: stats.birthtimeMs, name, pid, startedAt: readStart(path) };
}

/** Ordered by when each ticket appeared, so a job joins the line the moment others can see it. */
export function readLine(directory: string): Ticket[] {
  mkdirSync(directory, { recursive: true });
  const now = Date.now();
  const names = readdirSync(directory);
  const live = names.flatMap((name) => readLiveTicket({ directory, name, now }) ?? []);

  for (const name of names.filter((ticket) => !live.some((alive) => alive.name === ticket))) {
    rmSync(join(directory, name), { force: true });
  }

  return live.toSorted(
    (first, second) => first.createdAt - second.createdAt || first.name.localeCompare(second.name),
  );
}

/**
 * Whom a job would run beside: everyone who runs, and everyone ahead who still waits, since they go
 * first. So two never count the same free room as theirs, even when they start at the same moment.
 *
 * An older checkout's ticket doesn't say whether its job runs. By the rule it follows, it does once
 * fewer than `always` tickets stand before it, and until then it holds nobody back.
 */
export function getNeighbors({
  always,
  place: { ahead, behind },
}: {
  always: number;
  place: Place;
}): Ticket[] {
  return [
    ...ahead.filter(({ startedAt }, before) => startedAt !== undefined || before < always),
    ...behind.filter(({ startedAt }, after) => startedAt ?? ahead.length + 1 + after < always),
  ];
}

/**
 * Joins the line in `directory`, first come, first served, until `leave` or until this process
 * dies. A `label` ends the ticket's name, where the others in line can read it.
 */
export function joinLine({ directory, label }: { directory: string; label?: string }) {
  mkdirSync(directory, { recursive: true });
  const state = { text: WAITING, ticket: "", time: 0 };
  const pathOf = (ticket: string) => join(directory, ticket);

  /**
   * Written over in place, since the others read it all the time: emptied first, a running job's ticket
   * would say nothing for a moment. Also the heartbeat, and it brings back a ticket someone dropped.
   */
  function writeTicket(): void {
    // oxlint-disable-next-line no-bitwise -- open(2) takes its flags as bits
    const file = openSync(pathOf(state.ticket), constants.O_WRONLY | constants.O_CREAT);
    writeSync(file, state.text);
    closeSync(file);
  }

  /**
   * Every place in line gets a file name of its own. A process that read the line a moment ago can
   * still remove a name it saw disappear, so a name used again could lose the ticket of a running job.
   */
  function takeLastPlace(): void {
    const left = state.ticket;
    state.time = Math.max(Date.now(), state.time + 1);
    state.ticket = [state.time, process.pid, label].filter(Boolean).join("-");
    writeTicket();

    if (left) {
      rmSync(pathOf(left), { force: true });
    }
  }

  takeLastPlace();
  const heartbeat = setInterval(writeTicket, HEARTBEAT_MS);
  heartbeat.unref();

  function getPlace(): Place | undefined {
    writeTicket();
    const tickets = readLine(directory);
    const position = tickets.findIndex(({ name }) => name === state.ticket);

    return position === -1
      ? undefined
      : { ahead: tickets.slice(0, position), behind: tickets.slice(position + 1) };
  }

  return {
    getAhead: () => getPlace()?.ahead,
    isSomeoneWaiting: () =>
      getPlace()?.behind.some(({ startedAt }) => startedAt === false) ?? false,
    leave(): void {
      clearInterval(heartbeat);
      rmSync(pathOf(state.ticket), { force: true });
    },
    get ticket() {
      return state.ticket;
    },
    /**
     * `stepsBack` sends a waiting ticket to the end of the line. Its new place is again the moment
     * it appeared, so every process still reads one order, whichever version of this file it runs.
     */
    async waitSeconds(
      canStart: (place: Place) => boolean,
      stepsBack?: (line: { behind: Ticket[]; waited: number }) => boolean,
    ): Promise<number> {
      const started = performance.now();

      const isTurn = () => {
        const place = getPlace();

        if (place && canStart(place)) {
          state.text = String(Date.now());
          writeTicket();
          return true;
        }

        if (
          place &&
          stepsBack?.({ behind: place.behind, waited: (performance.now() - started) / 1000 })
        ) {
          takeLastPlace();
        }

        return false;
      };

      while (!isTurn()) {
        // oxlint-disable-next-line no-await-in-loop -- polls until a turn frees up
        await sleep(HEARTBEAT_MS);
      }

      const waited = (performance.now() - started) / 1000;

      if (waited > 1) {
        process.stderr.write(`Got a turn after ${waited.toFixed(0)}s.\n`);
      }

      return waited;
    },
  };
}
