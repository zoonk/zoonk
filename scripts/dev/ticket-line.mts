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
  const ticket = [Date.now(), process.pid, label].filter(Boolean).join("-");
  const path = join(directory, ticket);
  writeFileSync(path, "");

  const heartbeat = setInterval(() => writeFileSync(path, ""), HEARTBEAT_MS);
  heartbeat.unref();

  function getAhead(): string[] | undefined {
    if (!existsSync(path)) {
      writeFileSync(path, "");
    }

    const tickets = getLiveTickets(directory);
    const position = tickets.indexOf(ticket);
    return position === -1 ? undefined : tickets.slice(0, position);
  }

  return {
    getAhead,
    leave(): void {
      clearInterval(heartbeat);
      rmSync(path, { force: true });
    },
    ticket,
    /** Waits until `canStart` accepts the tickets ahead, and returns the seconds that took. */
    async wait(canStart: (ahead: string[]) => boolean): Promise<number> {
      const started = performance.now();

      const isTurn = () => {
        const ahead = getAhead();
        return ahead !== undefined && canStart(ahead);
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
