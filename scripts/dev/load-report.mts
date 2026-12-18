import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHORT_LIVED_LABEL, labelOf } from "./load-kinds.mts";
import {
  type ConcurrencyBucket,
  type QueueRecord,
  type QueueSummary,
  formatConcurrencyLines,
  formatQueueLines,
  summarizeConcurrency,
  summarizeQueue,
} from "./load-queue.mts";

export { readQueueRecords } from "./load-queue.mts";

export type MinuteRecord = {
  at: string;
  cores: number;
  cpu: { idle: number; system: number; user: number };
  kinds: Record<string, number>;
  load: number;
  memory: {
    compressedGb?: number;
    compressedMbPerSecond?: number;
    freeGb: number;
    swapGb?: number;
  };
  others: Record<string, number>;
  residentGb: Record<string, number>;
  seconds: number;
  worktrees: Record<string, Record<string, number>>;
};

type Ranked = [name: string, amount: number][];

type HourSummary = {
  busy: number;
  hour: Date;
  system: number;
  top?: [kind: string, share: number];
};

export type LoadSummary = {
  busy: number;
  capacity: number;
  compressedMbPerSecond?: number;
  concurrency: ConcurrencyBucket[];
  cores: number;
  expectedMinutes: number;
  hours: HourSummary[];
  kinds: Ranked;
  load: number;
  minutes: number;
  others: Ranked;
  queue?: QueueSummary;
  resident: Ranked;
  shortLived: number;
  swapGb?: number;
  system: number;
  worktrees: { kinds: Ranked; seconds: number; worktree: string }[];
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const PERCENT_WIDTH = 4;
const GIGABYTES_WIDTH = 5;
const TOP_WORKTREES = 8;
const TOP_OTHERS = 6;
const TOP_RESIDENT = 8;
const BAR_WIDTH = 20;
const PERCENT = 100;
const MIN_VISIBLE_SHARE = 0.005;

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function average(values: (number | undefined)[]): number | undefined {
  const known = values.filter((value) => value !== undefined);
  return known.length > 0 ? sum(known) / known.length : undefined;
}

function rank(totals: Map<string, number>): Ranked {
  return [...totals].toSorted(([, first], [, second]) => second - first);
}

function addAll(totals: Map<string, number>, values: Record<string, number>, scale = 1): void {
  for (const [key, value] of Object.entries(values)) {
    totals.set(key, (totals.get(key) ?? 0) + value * scale);
  }
}

function summarizeHour(hour: Date, records: MinuteRecord[]): HourSummary {
  const capacity = sum(records.map(({ cpu }) => cpu.user + cpu.system + cpu.idle));
  const kinds = new Map<string, number>();

  for (const record of records) {
    addAll(kinds, record.kinds);
  }

  const [top] = rank(kinds);

  return {
    busy: sum(records.map(({ cpu }) => cpu.user + cpu.system)) / capacity,
    hour,
    system: sum(records.map(({ cpu }) => cpu.system)) / capacity,
    top: top && [top[0], top[1] / capacity],
  };
}

function groupByHour(records: MinuteRecord[]): HourSummary[] {
  const hours = Map.groupBy(records, ({ at }) => Math.floor(Date.parse(at) / HOUR_MS) * HOUR_MS);
  return [...hours].map(([start, minutes]) => summarizeHour(new Date(start), minutes));
}

function summarizeWorktrees(records: MinuteRecord[]): LoadSummary["worktrees"] {
  const perWorktree = new Map<string, Map<string, number>>();

  for (const record of records) {
    for (const [worktree, kinds] of Object.entries(record.worktrees)) {
      const totals = perWorktree.get(worktree) ?? new Map<string, number>();
      addAll(totals, kinds);
      perWorktree.set(worktree, totals);
    }
  }

  return [...perWorktree]
    .map(([worktree, kinds]) => ({
      kinds: rank(kinds),
      seconds: sum([...kinds.values()]),
      worktree,
    }))
    .toSorted((first, second) => second.seconds - first.seconds)
    .slice(0, TOP_WORKTREES);
}

/** What the minutes since `since` say about where the machine's CPU and memory went. */
export function summarizeLoad({
  queueRecords = [],
  records,
  since,
  until,
}: {
  queueRecords?: QueueRecord[];
  records: MinuteRecord[];
  since: Date;
  until: Date;
}): LoadSummary | undefined {
  const window = records.filter(({ at }) => at > since.toISOString() && at <= until.toISOString());

  if (window.length === 0) {
    return undefined;
  }

  const queueWindow = queueRecords.filter(
    ({ at }) => at > since.toISOString() && at <= until.toISOString(),
  );

  const user = sum(window.map(({ cpu }) => cpu.user));
  const system = sum(window.map(({ cpu }) => cpu.system));
  const capacity = user + system + sum(window.map(({ cpu }) => cpu.idle));
  const kinds = new Map<string, number>();
  const others = new Map<string, number>();
  const resident = new Map<string, number>();

  for (const record of window) {
    addAll(kinds, record.kinds);
    addAll(others, record.others);
    addAll(resident, record.residentGb, 1 / window.length);
  }

  return {
    busy: user + system,
    capacity,
    compressedMbPerSecond: average(window.map(({ memory }) => memory.compressedMbPerSecond)),
    concurrency: summarizeConcurrency(window),
    cores: window.at(-1)?.cores ?? 0,
    expectedMinutes: Math.round((until.getTime() - since.getTime()) / MINUTE_MS),
    hours: groupByHour(window),
    kinds: rank(kinds),
    load: average(window.map(({ load }) => load)) ?? 0,
    minutes: window.length,
    others: rank(others).slice(0, TOP_OTHERS),
    queue: summarizeQueue(queueWindow),
    resident: rank(resident).slice(0, TOP_RESIDENT),
    shortLived: Math.max(0, user + system - sum([...kinds.values()])),
    swapGb: average(window.map(({ memory }) => memory.swapGb)),
    system,
    worktrees: summarizeWorktrees(window),
  };
}

/** Rows under half a percent round to 0% and only crowd the report. */
function isVisible(seconds: number, capacity: number): boolean {
  return seconds / capacity >= MIN_VISIBLE_SHARE;
}

function percent(share: number): string {
  return `${Math.round(share * PERCENT)}%`.padStart(PERCENT_WIDTH);
}

function bar(share: number): string {
  const filled = Math.round(Math.min(1, share) * BAR_WIDTH);
  return `${"█".repeat(filled)}${"░".repeat(BAR_WIDTH - filled)}`;
}

function hourLabel(hour: Date): string {
  return hour.toLocaleString("en-US", {
    day: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "short",
  });
}

function formatWorktree(
  { kinds, seconds, worktree }: LoadSummary["worktrees"][number],
  { capacity, describe }: { capacity: number; describe: (worktree: string) => string },
): string {
  const parts = kinds
    .filter(([, kindSeconds]) => isVisible(kindSeconds, capacity))
    .slice(0, 2)
    .map(
      ([kind, kindSeconds]) =>
        `${labelOf(kind).split(" (")[0]} ${percent(kindSeconds / capacity).trim()}`,
    );

  return `  ${percent(seconds / capacity)}  ${describe(worktree)}${parts.length > 0 ? `: ${parts.join(", ")}` : ""}`;
}

function section(title: string, rows: string[]): string[] {
  return rows.length > 0 ? ["", title, ...rows] : [];
}

/** The report `pnpm dev:load` prints; `describe` names a checkout, such as by its branch. */
export function formatLoadReport({
  describe,
  hours,
  summary,
}: {
  describe: (worktree: string) => string;
  hours: number;
  summary: LoadSummary;
}): string {
  const { capacity } = summary;

  const memory = [
    summary.swapGb === undefined ? "" : `Swap in use: ${summary.swapGb.toFixed(1)} GB.`,
    summary.compressedMbPerSecond === undefined
      ? ""
      : `The kernel compressed ${Math.round(summary.compressedMbPerSecond)} MB of memory a second.`,
  ].filter(Boolean);

  return [
    `CPU and memory on this machine over the last ${hours} h: ${summary.cores} cores, ${summary.minutes} of ${summary.expectedMinutes} minutes recorded.`,
    `Busy ${percent(summary.busy / capacity).trim()} of the time (kernel ${percent(summary.system / capacity).trim()}), load average ${Math.round(summary.load)}. ${memory.join(" ")}`.trim(),
    "",
    `Where the CPU went (share of all ${summary.cores} cores)`,
    ...summary.kinds
      .filter(([, seconds]) => isVisible(seconds, capacity))
      .map(([kind, seconds]) => `  ${percent(seconds / capacity)}  ${labelOf(kind)}`),
    `  ${percent(summary.shortLived / capacity)}  ${SHORT_LIVED_LABEL}`,
    `  ${percent(1 - summary.busy / capacity)}  Idle`,
    "",
    "Checkouts that used the most",
    ...summary.worktrees
      .filter((entry) => isVisible(entry.seconds, capacity))
      .map((entry) => formatWorktree(entry, { capacity, describe })),
    ...section(
      `Biggest commands in "${labelOf("other")}" and "${labelOf("agent-commands")}"`,
      summary.others
        .filter(([, seconds]) => isVisible(seconds, capacity))
        .map(([name, seconds]) => `  ${percent(seconds / capacity)}  ${name}`),
    ),
    "",
    "Hour by hour (busy share, kernel share, biggest job)",
    ...summary.hours.map(
      ({ busy, hour, system, top }) =>
        `  ${hourLabel(hour)}  ${bar(busy)} ${percent(busy)}, kernel ${percent(system).trim()}${top ? `; ${labelOf(top[0]).split(" (")[0]} ${percent(top[1]).trim()}` : ""}`,
    ),
    ...section(
      "Build activity per minute (active checkout builds)",
      formatConcurrencyLines({ buckets: summary.concurrency, minutes: summary.minutes, percent }),
    ),
    ...section("Build queue", formatQueueLines(summary.queue)),
    "",
    "Memory held on average",
    ...summary.resident.map(
      ([kind, gigabytes]) =>
        `  ${gigabytes.toFixed(1).padStart(GIGABYTES_WIDTH)} GB  ${labelOf(kind)}`,
    ),
  ].join("\n");
}

function isMinuteRecord(value: unknown): value is MinuteRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "at" in value &&
    typeof value.at === "string" &&
    "cpu" in value &&
    typeof value.cpu === "object" &&
    "kinds" in value &&
    typeof value.kinds === "object"
  );
}

export function readMinuteRecords({
  directory,
  since,
}: {
  directory: string;
  since: Date;
}): MinuteRecord[] {
  if (!existsSync(directory)) {
    return [];
  }

  const firstDay = since.toISOString().slice(0, 10);

  return readdirSync(directory)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.jsonl$/u.test(name) && name.slice(0, 10) >= firstDay)
    .toSorted()
    .flatMap((name) => readFileSync(path.join(directory, name), "utf8").split("\n"))
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const record: unknown = JSON.parse(line);
        return isMinuteRecord(record) ? [record] : [];
      } catch {
        // A line the recorder was writing when it stopped.
        return [];
      }
    });
}
