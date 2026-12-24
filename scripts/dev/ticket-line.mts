import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isProcessRunning } from "../../packages/utils/src/process.ts";

const HEARTBEAT_MS = 2000;
// A running process whose ticket went this long without a heartbeat reused a finished job's PID.
const ABANDONED_TICKET_MS = 600_000;

type Ticket = { createdAt: number; name: string };

function readLiveTicket({
  directory,
  name,
  now,
}: {
  directory: string;
  name: string;
  now: number;
}): Ticket | undefined {
  const stats = statSync(join(directory, name), { throwIfNoEntry: false });
  const pid = Number(name.split("-")[1]);

  if (!stats || now - stats.mtimeMs > ABANDONED_TICKET_MS || !isProcessRunning(pid)) {
    return undefined;
  }

  return { createdAt: stats.birthtimeMs, name };
}

/** Ordered by when each ticket appeared, so a job joins the line the moment others can see it. */
function getLiveTickets(directory: string): string[] {
  const now = Date.now();
  const names = readdirSync(directory);
  const live = names.flatMap((name) => readLiveTicket({ directory, name, now }) ?? []);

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

/**
 * Joins the line in `directory`, first come, first served, until `leave` or until this process
 * dies. A `label` ends the ticket's name, where the others in line can read it.
 */
export function joinLine({ directory, label }: { directory: string; label?: string }) {
  mkdirSync(directory, { recursive: true });
  const state = { ticket: "", time: 0 };
  const pathOf = (ticket: string) => join(directory, ticket);

  /**
   * Every place in line gets a file name of its own. A process that read the line a moment ago can
   * still remove a name it saw disappear, so a name used again could lose the ticket of a running job.
   */
  function takeLastPlace(): void {
    const left = state.ticket;
    state.time = Math.max(Date.now(), state.time + 1);
    state.ticket = [state.time, process.pid, label].filter(Boolean).join("-");
    writeFileSync(pathOf(state.ticket), "");

    if (left) {
      rmSync(pathOf(left), { force: true });
    }
  }

  takeLastPlace();
  const heartbeat = setInterval(() => writeFileSync(pathOf(state.ticket), ""), HEARTBEAT_MS);
  heartbeat.unref();

  function getPlace(): { ahead: string[]; behind: string[] } | undefined {
    if (!existsSync(pathOf(state.ticket))) {
      writeFileSync(pathOf(state.ticket), "");
    }

    const tickets = getLiveTickets(directory);
    const position = tickets.indexOf(state.ticket);

    return position === -1
      ? undefined
      : { ahead: tickets.slice(0, position), behind: tickets.slice(position + 1) };
  }

  return {
    getAhead: () => getPlace()?.ahead,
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
      canStart: (ahead: string[]) => boolean,
      stepsBack?: (line: { behind: string[]; waited: number }) => boolean,
    ): Promise<number> {
      const started = performance.now();

      const isTurn = () => {
        const place = getPlace();

        if (place && canStart(place.ahead)) {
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
