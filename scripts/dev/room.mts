import { totalmem } from "node:os";
import { type MemoryCounters, readMemoryCounters } from "./load-machine.mts";

const GIGABYTE = 1024 ** 3;
const MEGABYTE = 1024 ** 2;

// What a job takes: a build or a suite most of this within its first minute, a focused test hardly any.
const GROWING_MS = 60_000;
const QUICK_SECONDS = 30;
const QUICK_JOB_GB = 2;
const LONG_JOB_GB = 6;
// Below this, macOS drops programs it's running from memory and reads them from disk again.
const OPEN_FILES_GB = 6;
// A Mac that has to compress more than this is already short of memory, however much looks free.
const CALM_MB_PER_SECOND = 200;

export type Reading = MemoryCounters & { at: number };
export type Job = { startedAt: number; usualSeconds: number };

const memoryFor = (usualSeconds: number) =>
  usualSeconds <= QUICK_SECONDS ? QUICK_JOB_GB : LONG_JOB_GB;

function compressedMbPerSecond(before: Reading, after: Reading): number {
  const pages = (after.compressions ?? Infinity) - (before.compressions ?? 0);
  return (pages * (after.pageBytes ?? 0)) / MEGABYTE / ((after.at - before.at) / 1000);
}

export function fitsOneMore({
  before,
  now,
  running,
  totalGb,
  usualSeconds,
}: {
  before: Reading;
  now: Reading;
  running: Job[];
  totalGb: number;
  usualSeconds: number;
}): boolean {
  if (now.usedGb === undefined) {
    return false;
  }

  // As a job grows, its memory moves from what's still to come into what's in use.
  const stillToCome = running.reduce((total, job) => {
    const grown = Math.min(1, (now.at - job.startedAt) / GROWING_MS);
    return total + memoryFor(job.usualSeconds) * (1 - grown);
  }, 0);

  return (
    totalGb - now.usedGb - OPEN_FILES_GB >= memoryFor(usualSeconds) + stillToCome &&
    compressedMbPerSecond(before, now) < CALM_MB_PER_SECOND
  );
}

/**
 * `fitsOneMore` for a job that asks every few seconds while it waits. The first answer is always no:
 * it takes two readings to know how hard the machine is compressing. Only macOS says enough about its
 * memory, so anywhere else the answer stays no.
 */
export function watchRoom(usualSeconds: number): (running: Job[]) => boolean {
  const state: { before?: Reading } = {};

  return (running) => {
    const { before } = state;
    const now: Reading = { ...readMemoryCounters(), at: Date.now() };
    state.before = now;

    return before
      ? fitsOneMore({ before, now, running, totalGb: totalmem() / GIGABYTE, usualSeconds })
      : false;
  };
}
