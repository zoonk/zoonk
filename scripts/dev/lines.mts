import { statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { MS_PER_HOUR } from "../../packages/utils/src/date.ts";

const defaultDirectory = join(homedir(), ".cache", "zoonk", "queue");
const RELEASE_HOURS = 3;

export const queueDirectory = process.env.ZOONK_QUEUE_DIR ?? defaultDirectory;
export const serverDirectory = `${queueDirectory}-servers`;
export const releaseMark = join(dirname(queueDirectory), "release-first");

/**
 * Whether `pnpm release:first` holds this process back. The release's own commands have a ticket, and
 * so has a step inside a job that already runs. The mark expires, so a release that stops halfway
 * holds nobody up for good.
 */
export function isHeldByRelease(): boolean {
  const mark = process.env.ZOONK_QUEUE_TICKET
    ? undefined
    : statSync(releaseMark, { throwIfNoEntry: false });

  return mark !== undefined && Date.now() - mark.mtimeMs < RELEASE_HOURS * MS_PER_HOUR;
}
