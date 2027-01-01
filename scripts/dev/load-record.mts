// Runs detached from the checkout that started it, so it imports only from Node and repository files
// that import only from Node.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { cpus, freemem, homedir, loadavg } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { tryExclusiveLock } from "./exclusive-lock.mts";
import {
  type CpuTimes,
  type MemoryCounters,
  readCpuTimes,
  readCwd,
  readFootprints,
  readMemoryCounters,
  readProcesses,
  readWorktreeRoots,
} from "./load-machine.mts";
import {
  type IntervalUse,
  type ProcessSample,
  type Resolver,
  accountInterval,
  addTo,
  describeCommand,
  isUnnamedKind,
  kindOf,
} from "./load-sample.mts";

export const LOAD_DIRECTORY = path.join(homedir(), ".cache", "zoonk", "load");
export const RECORDER_LOCK = path.join(LOAD_DIRECTORY, "recorder.lock");

// A process that lives less than a sample is missed; compiler and type-check workers live a few seconds.
const SAMPLE_MS = 2000;
const MINUTE_MS = 60_000;
const ROOTS_REFRESH_MS = 10 * MINUTE_MS;
const KEEP_DAYS = 14;
const DAY_MS = 24 * 60 * MINUTE_MS;
const TOP_OTHERS = 8;
const GIGABYTE = 1024 ** 3;
const KILOBYTE = 1024;
const ROUND = 10;
// Smaller holdings would only crowd the report.
const MIN_HELD_GB = 0.1;
const MAX_CACHED_FOLDERS = 10_000;

const sources = ["load-record.mts", "load-sample.mts", "load-machine.mts", "load-kinds.mts"].map(
  (name) => path.join(import.meta.dirname, name),
);

const round = (value: number) => Math.round(value * ROUND) / ROUND;

function toSeconds(totals: Map<string, number>, limit?: number): Record<string, number> {
  const entries = [...totals]
    .toSorted(([, first], [, second]) => second - first)
    .slice(0, limit)
    .map(([key, ms]) => [key, round(ms / 1000)] as const)
    .filter(([, seconds]) => seconds > 0);

  return Object.fromEntries(entries);
}

const toGigabytes = (totals: Map<string, number>): Record<string, number> =>
  Object.fromEntries(
    [...totals]
      .filter(([, gigabytes]) => gigabytes >= MIN_HELD_GB)
      .map(([name, gigabytes]) => [name, round(gigabytes)]),
  );

/** The memory held now by kind of job, and by command for the kinds that don't name one. */
function measureMemory(processes: ProcessSample[]) {
  const footprints = readFootprints();

  if (!footprints) {
    return {};
  }

  const resolver: Resolver = {
    byPid: new Map(processes.map((process) => [process.pid, process])),
    kinds: new Map(),
    roots: [],
    worktrees: new Map(),
  };

  const kinds = new Map<string, number>();
  const others = new Map<string, number>();

  for (const process of processes) {
    const gigabytes = footprints.get(process.pid) ?? 0;
    const kind = kindOf(resolver, process.pid);
    addTo(kinds, kind, gigabytes);

    if (isUnnamedKind(kind)) {
      addTo(others, describeCommand(process.command), gigabytes);
    }
  }

  return { heldGb: toGigabytes(kinds), heldOthersGb: toGigabytes(others) };
}

type Minute = {
  cpu: CpuTimes;
  kinds: Map<string, number>;
  others: Map<string, number>;
  startedAt: number;
  worktrees: Map<string, Map<string, number>>;
};

function emptyMinute(startedAt: number): Minute {
  return {
    cpu: { idle: 0, system: 0, user: 0 },
    kinds: new Map(),
    others: new Map(),
    startedAt,
    worktrees: new Map(),
  };
}

function addInterval(minute: Minute, use: IntervalUse): void {
  for (const [kind, ms] of use.kinds) {
    addTo(minute.kinds, kind, ms);
  }

  for (const [name, ms] of use.others) {
    addTo(minute.others, name, ms);
  }

  for (const [worktree, perKind] of use.worktrees) {
    const totals = minute.worktrees.get(worktree) ?? new Map<string, number>();

    for (const [kind, ms] of perKind) {
      addTo(totals, kind, ms);
    }

    minute.worktrees.set(worktree, totals);
  }
}

function writeMinute({
  compressionsBefore,
  memory,
  minute,
  now,
  processes,
}: {
  compressionsBefore?: number;
  memory: MemoryCounters;
  minute: Minute;
  now: number;
  processes: ProcessSample[];
}): void {
  const seconds = (now - minute.startedAt) / 1000;

  const compressedMbPerSecond =
    memory.compressions !== undefined && compressionsBefore !== undefined && memory.pageBytes
      ? round(
          ((memory.compressions - compressionsBefore) * memory.pageBytes) /
            (KILOBYTE * KILOBYTE) /
            seconds,
        )
      : undefined;

  const record = {
    at: new Date(now).toISOString(),
    cores: cpus().length,
    cpu: {
      idle: round(minute.cpu.idle / 1000),
      system: round(minute.cpu.system / 1000),
      user: round(minute.cpu.user / 1000),
    },
    ...measureMemory(processes),
    kinds: toSeconds(minute.kinds),
    load: round(loadavg()[0] ?? 0),
    memory: {
      compressedGb: memory.compressedGb === undefined ? undefined : round(memory.compressedGb),
      compressedMbPerSecond,
      freeGb: round(freemem() / GIGABYTE),
      swapGb: memory.swapGb === undefined ? undefined : round(memory.swapGb),
      usedGb: memory.usedGb === undefined ? undefined : round(memory.usedGb),
    },
    others: toSeconds(minute.others, TOP_OTHERS),
    // `pnpm dev:load` in a checkout from before December 29, 2026 reads this log too, and crashes without it.
    residentGb: {},
    seconds: round(seconds),
    worktrees: Object.fromEntries(
      [...minute.worktrees].map(([worktree, perKind]) => [worktree, toSeconds(perKind)]),
    ),
  };

  mkdirSync(LOAD_DIRECTORY, { recursive: true });

  appendFileSync(
    path.join(LOAD_DIRECTORY, `${record.at.slice(0, 10)}.jsonl`),
    `${JSON.stringify(record)}\n`,
  );
}

const DATED_LOG_PATTERN = /^(?:queue-)?(?<day>\d{4}-\d{2}-\d{2})\.jsonl$/u;

function pruneOldDays(now: number): void {
  const oldest = new Date(now - KEEP_DAYS * DAY_MS).toISOString().slice(0, 10);

  for (const name of readdirSync(LOAD_DIRECTORY)) {
    const day = DATED_LOG_PATTERN.exec(name)?.groups?.day;

    if (day && day < oldest) {
      rmSync(path.join(LOAD_DIRECTORY, name), { force: true });
    }
  }
}

function sourceStamp(): string {
  return sources.map((source) => (existsSync(source) ? statSync(source).mtimeMs : 0)).join(",");
}

type RecorderState = {
  before: Map<number, ProcessSample>;
  compressions?: number;
  cpu: CpuTimes;
  cwdOf: (process: ProcessSample) => string | undefined;
  minute: Minute;
  roots: string[];
  rootsAt: number;
};

/** Adds what happened since the last sample, and writes the minute once it's full. */
function recordSample(state: RecorderState, processes: ProcessSample[]): void {
  const cpu = readCpuTimes();
  const now = Date.now();
  const { before, cwdOf, roots } = state;

  addInterval(state.minute, accountInterval({ after: processes, before, cwdOf, roots }));
  state.minute.cpu.idle += cpu.idle - state.cpu.idle;
  state.minute.cpu.system += cpu.system - state.cpu.system;
  state.minute.cpu.user += cpu.user - state.cpu.user;
  state.before = new Map(processes.map((sample) => [sample.pid, sample]));
  state.cpu = cpu;

  if (now - state.minute.startedAt >= MINUTE_MS) {
    const memory = readMemoryCounters();
    const compressionsBefore = state.compressions;
    writeMinute({ compressionsBefore, memory, minute: state.minute, now, processes });
    state.compressions = memory.compressions;
    state.minute = emptyMinute(now);
    pruneOldDays(now);
  }

  if (now - state.rootsAt >= ROOTS_REFRESH_MS) {
    state.roots = readWorktreeRoots() ?? state.roots;
    state.rootsAt = now;
  }
}

function cachedCwdReader(): (process: ProcessSample) => string | undefined {
  const cache = new Map<string, string | undefined>();

  return ({ command, pid }) => {
    const key = `${pid} ${command}`;

    if (!cache.has(key)) {
      // Entries for exited processes would otherwise pile up for as long as the recorder runs.
      if (cache.size > MAX_CACHED_FOLDERS) {
        cache.clear();
      }

      cache.set(key, readCwd(pid));
    }

    return cache.get(key);
  };
}

/**
 * Samples every process each `SAMPLE_MS` and appends a line a minute to `LOAD_DIRECTORY`. One
 * recorder runs per machine; it stops when its checkout's copy changes or goes, so the next
 * `pnpm worktree:setup` or `pnpm dev:load` starts the current one. A sample `ps` fails is skipped,
 * so the next one counts from the last good one. It keeps the normal priority: on a full machine a
 * lower one gets no turn, and what ran in the gap goes unseen.
 */
export async function recordLoad(): Promise<void> {
  const first = readProcesses();

  if (!first || tryExclusiveLock(RECORDER_LOCK) === undefined) {
    return;
  }

  const stamp = sourceStamp();

  const state: RecorderState = {
    before: new Map(first.map((sample) => [sample.pid, sample])),
    compressions: readMemoryCounters().compressions,
    cpu: readCpuTimes(),
    cwdOf: cachedCwdReader(),
    minute: emptyMinute(Date.now()),
    roots: readWorktreeRoots() ?? [],
    rootsAt: Date.now(),
  };

  while (sourceStamp() === stamp) {
    // oxlint-disable-next-line no-await-in-loop -- each sample waits for the previous one
    await sleep(SAMPLE_MS);
    const processes = readProcesses();

    if (processes) {
      recordSample(state, processes);
    }
  }
}

/**
 * Starts the recorder apart from the caller unless one already runs. macOS only, since its
 * single-recorder lock is macOS's.
 */
export function startLoadRecorder(): void {
  if (process.platform !== "darwin") {
    return;
  }

  spawn(process.execPath, [path.join(import.meta.dirname, "load.mts"), "--record"], {
    cwd: homedir(),
    detached: true,
    stdio: "ignore",
  }).unref();
}
