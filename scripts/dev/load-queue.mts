import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type QueueRecord = {
  at: string;
  command: string;
  cores: number;
  exit?: number | null;
  offloaded?: string;
  ranSec?: number;
  slots: number;
  waitedSec: number;
};

export type QueueSummary = {
  medianWaitSec: number;
  offloaded: number;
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
const MEDIAN = 0.5;
const P95 = 0.95;
const SECONDS_PER_MINUTE = 60;

export function summarizeConcurrency(
  records: {
    kinds: Record<string, number>;
    load: number;
    memory: { compressedMbPerSecond?: number };
  }[],
): ConcurrencyBucket[] {
  const buckets = new Map<number, typeof records>();

  for (const record of records) {
    const active = BUILD_KINDS.filter(
      (kind) => (record.kinds[kind] ?? 0) >= ACTIVE_BUILD_CPU_SECONDS,
    ).length;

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

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) {
    return 0;
  }

  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0;
}

export function summarizeQueue(records: QueueRecord[]): QueueSummary | undefined {
  if (records.length === 0) {
    return undefined;
  }

  const waited = records.map(({ waitedSec }) => waitedSec).toSorted((a, b) => a - b);
  const offloaded = records.filter(({ offloaded: target }) => Boolean(target)).length;
  const ranSec = records.reduce((total, { ranSec: ran }) => total + (ran ?? 0), 0);

  return {
    medianWaitSec: percentile(waited, MEDIAN),
    offloaded,
    p95WaitSec: percentile(waited, P95),
    ranMinutes: ranSec / SECONDS_PER_MINUTE,
    turns: records.length,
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
    const label = count === 1 ? "1 build " : `${count} builds`;

    const compression =
      compressedMbPerSecond === undefined
        ? ""
        : `, ${Math.round(compressedMbPerSecond)} MB/s compressed`;

    return `  ${share}  ${label} (${countMinutes} min): load ${load.toFixed(1)}${compression}`;
  });
}

export function formatQueueLines(queue: QueueSummary | undefined): string[] {
  return queue
    ? [
        `  ${queue.turns} turns (${queue.offloaded} sent to GitHub), median wait ${queue.medianWaitSec.toFixed(1)}s, p95 ${queue.p95WaitSec.toFixed(1)}s, ${queue.ranMinutes.toFixed(1)} min run time`,
      ]
    : [];
}

export function readQueueRecords({
  directory,
  since,
}: {
  directory: string;
  since: Date;
}): QueueRecord[] {
  const file = path.join(directory, "queue.jsonl");

  if (!existsSync(file)) {
    return [];
  }

  const cutoff = since.toISOString();

  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const record: unknown = JSON.parse(line);
        return isQueueRecord(record) && record.at > cutoff ? [record] : [];
      } catch {
        return [];
      }
    });
}
