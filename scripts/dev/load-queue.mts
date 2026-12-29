import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export type QueueRecord = {
  at: string;
  /** How many other jobs it started beside. */
  beside?: number;
  command: string;
  deferred?: string;
  ranSec?: number;
  waitedSec: number;
};

export type QueueSummary = {
  deferred: number;
  medianWaitSec: number;
  p95WaitSec: number;
  ranMinutes: number;
  turns: number;
};

export type ConcurrencyBucket = {
  compressedMbPerSecond?: number;
  count: number;
  load: number;
  minutes: number;
};

const BUILD_KINDS = ["web-build", "android-build", "apple-build"] as const;
const ACTIVE_BUILD_CPU_SECONDS = 30;
const MAX_BUCKET_COUNT = 3;
const P95 = 0.95;
const SECONDS_PER_MINUTE = 60;
const QUEUE_FILE_PATTERN = /^queue-(?<day>\d{4}-\d{2}-\d{2})\.jsonl$/u;

function activeBuildsInMinute(record: {
  kinds: Record<string, number>;
  worktrees?: Record<string, Record<string, number>>;
}): number {
  let active = 0;

  for (const kind of BUILD_KINDS) {
    let attributed = 0;

    for (const perKind of Object.values(record.worktrees ?? {})) {
      const seconds = perKind[kind] ?? 0;
      attributed += seconds;

      if (seconds >= ACTIVE_BUILD_CPU_SECONDS) {
        active += 1;
      }
    }

    const unattributed = Math.max(0, (record.kinds[kind] ?? 0) - attributed);

    if (unattributed >= ACTIVE_BUILD_CPU_SECONDS) {
      active += 1;
    }
  }

  return Math.min(MAX_BUCKET_COUNT, active);
}

export function summarizeConcurrency(
  records: {
    kinds: Record<string, number>;
    load: number;
    memory: { compressedMbPerSecond?: number };
    worktrees?: Record<string, Record<string, number>>;
  }[],
): ConcurrencyBucket[] {
  const buckets = new Map<number, typeof records>();

  for (const record of records) {
    const active = activeBuildsInMinute(record);
    const list = buckets.get(active) ?? [];
    list.push(record);
    buckets.set(active, list);
  }

  return [...buckets]
    .toSorted(([first], [second]) => first - second)
    .map(([count, group]) => {
      const rates = group
        .map(({ memory }) => memory.compressedMbPerSecond)
        .filter((value) => value !== undefined);

      return {
        compressedMbPerSecond:
          rates.length > 0
            ? rates.reduce((sum, value) => sum + value, 0) / rates.length
            : undefined,
        count,
        load: group.reduce((sum, { load }) => sum + load, 0) / group.length,
        minutes: group.length,
      };
    });
}

function median(sorted: number[]): number {
  if (sorted.length === 0) {
    return 0;
  }

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

const RECENT_TURNS = 9;
const ENOUGH_TURNS = 3;

/** How long this command's latest turns usually ran, or undefined before it has run a few times. */
export function usualSeconds(records: QueueRecord[], command: string): number | undefined {
  const ran = records
    .filter((record) => record.command === command)
    .flatMap(({ ranSec }) => (ranSec === undefined ? [] : [ranSec]))
    .slice(-RECENT_TURNS);

  return ran.length < ENOUGH_TURNS ? undefined : median(ran.toSorted((a, b) => a - b));
}

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) {
    return 0;
  }

  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1));
  return sorted[index] ?? 0;
}

export function summarizeQueue(records: QueueRecord[]): QueueSummary | undefined {
  if (records.length === 0) {
    return undefined;
  }

  const granted = records.filter(({ deferred }) => !deferred);
  const deferred = records.length - granted.length;
  const waited = granted.map(({ waitedSec }) => waitedSec).toSorted((a, b) => a - b);
  const ranSec = granted.reduce((total, { ranSec: ran }) => total + (ran ?? 0), 0);

  return {
    deferred,
    medianWaitSec: median(waited),
    p95WaitSec: percentile(waited, P95),
    ranMinutes: ranSec / SECONDS_PER_MINUTE,
    turns: granted.length,
  };
}

function isQueueRecord(value: unknown): value is QueueRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "at" in value &&
    typeof value.at === "string" &&
    "waitedSec" in value &&
    typeof value.waitedSec === "number"
  );
}

export function formatConcurrencyLines({
  buckets,
  minutes,
  percent,
}: {
  buckets: ConcurrencyBucket[];
  minutes: number;
  percent: (share: number) => string;
}): string[] {
  return buckets.map(({ compressedMbPerSecond, count, load, minutes: countMinutes }) => {
    const share = percent(countMinutes / minutes);

    let label = `${count} builds `;

    if (count === 1) {
      label = "1 build  ";
    } else if (count >= MAX_BUCKET_COUNT) {
      label = `${MAX_BUCKET_COUNT}+ builds`;
    }

    const compression =
      compressedMbPerSecond === undefined
        ? ""
        : `, ${Math.round(compressedMbPerSecond)} MB/s compressed`;

    return `  ${share}  ${label} (${countMinutes} min): load ${load.toFixed(1)}${compression}`;
  });
}

export function formatQueueLines(queue: QueueSummary | undefined): string[] {
  if (!queue) {
    return [];
  }

  return [
    `  ${queue.turns} turns (${queue.deferred} busy/deferred), median wait ${queue.medianWaitSec.toFixed(1)}s, p95 ${queue.p95WaitSec.toFixed(1)}s, ${queue.ranMinutes.toFixed(1)} min run time`,
  ];
}

/** The records written after `since` in the folder's day files, whose day `pattern` names `day`. */
export function readDatedRecords<DatedRecord extends { at: string }>({
  directory,
  isRecord,
  pattern,
  since,
}: {
  directory: string;
  isRecord: (value: unknown) => value is DatedRecord;
  pattern: RegExp;
  since: Date;
}): DatedRecord[] {
  if (!existsSync(directory)) {
    return [];
  }

  const cutoff = since.toISOString();
  const firstDay = cutoff.slice(0, 10);

  return readdirSync(directory)
    .filter((name) => {
      const day = pattern.exec(name)?.groups?.day;
      return Boolean(day && day >= firstDay);
    })
    .toSorted()
    .flatMap((name) => readFileSync(path.join(directory, name), "utf8").split("\n"))
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const record: unknown = JSON.parse(line);
        return isRecord(record) && record.at > cutoff ? [record] : [];
      } catch {
        // A line its writer was on when it stopped.
        return [];
      }
    });
}

export function readQueueRecords(options: { directory: string; since: Date }): QueueRecord[] {
  return readDatedRecords({ ...options, isRecord: isQueueRecord, pattern: QUEUE_FILE_PATTERN });
}
