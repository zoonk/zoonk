// The load recorder runs detached from the checkout that started it, so it imports only from Node.
import path from "node:path";
import { matchKind } from "./load-kinds.mts";
import { parseElapsedMs } from "./process-time.mts";

// Only a process that used this much CPU in a sample is worth an `lsof` to find its checkout.
const CWD_LOOKUP_MS = 500;
const MAX_ANCESTORS = 40;
const MAX_OTHER_NAME = 60;

// A runtime's script says what ran; a shell's arguments don't.
const runtimes = new Set(["node", "python3", "Python", "pnpm", "npx"]);

export type ProcessSample = { command: string; cpuMs: number; pid: number; ppid: number };

export type IntervalUse = {
  kinds: Map<string, number>;
  others: Map<string, number>;
  worktrees: Map<string, Map<string, number>>;
};

export type Resolver = {
  byPid: Map<number, ProcessSample>;
  cwdOf?: (process: ProcessSample) => string | undefined;
  kinds: Map<number, string>;
  roots: string[];
  worktrees: Map<number, string>;
};

export function addTo<Key>(totals: Map<Key, number>, key: Key, amount: number): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}

/** The checkout `text` names, longest root first so a nested checkout wins over its parent. */
function rootIn(text: string, roots: string[]): string | undefined {
  return roots.find(
    (root) => text.includes(`${root}/`) || text.includes(`${root} `) || text.endsWith(root),
  );
}

/** A command no rule names takes its parent's kind: a shell an agent starts is the agent's work. */
export function kindOf(resolver: Resolver, pid: number, depth = 0): string {
  const known = resolver.kinds.get(pid);
  const process = resolver.byPid.get(pid);

  if (known || !process) {
    return known ?? "other";
  }

  const parent =
    process.ppid > 1 && depth < MAX_ANCESTORS ? kindOf(resolver, process.ppid, depth + 1) : "other";

  const kind = matchKind(process.command) ?? (parent === "agents" ? "agent-commands" : parent);
  resolver.kinds.set(pid, kind);
  return kind;
}

function worktreeOf(resolver: Resolver, pid: number, depth = 0): string {
  const known = resolver.worktrees.get(pid);
  const process = resolver.byPid.get(pid);

  if (known !== undefined || !process) {
    return known ?? "";
  }

  const parent =
    process.ppid > 1 && depth < MAX_ANCESTORS ? worktreeOf(resolver, process.ppid, depth + 1) : "";

  const worktree = rootIn(process.command, resolver.roots) ?? parent;
  resolver.worktrees.set(pid, worktree);
  return worktree;
}

/** Where a busy process runs, from its working directory when neither it nor its parents name a checkout. */
function busyWorktreeOf(resolver: Resolver, process: ProcessSample, usedMs: number): string {
  const named = worktreeOf(resolver, process.pid);

  if (named || usedMs < CWD_LOOKUP_MS || !resolver.cwdOf) {
    return named;
  }

  const cwd = resolver.cwdOf(process);
  return cwd ? (rootIn(`${cwd}/`, resolver.roots) ?? "") : "";
}

export function describeCommand(command: string): string {
  const [program = "", ...rest] = command.split(" ");
  const name = path.basename(program);
  const script = rest.find((argument) => argument && !argument.startsWith("-"));

  return (runtimes.has(name) && script ? `${name} ${path.basename(script)}` : name).slice(
    0,
    MAX_OTHER_NAME,
  );
}

/** A kind that says who ran a command but not what it was, so the report names its biggest commands. */
export function isUnnamedKind(kind: string): boolean {
  return kind === "other" || kind === "agent-commands";
}

/** Splits the CPU each process used since `before` by the kind of job and the checkout it ran for. */
export function accountInterval({
  after,
  before,
  cwdOf,
  roots,
}: {
  after: ProcessSample[];
  before: Map<number, ProcessSample>;
  cwdOf?: (process: ProcessSample) => string | undefined;
  roots: string[];
}): IntervalUse {
  const resolver: Resolver = {
    byPid: new Map(after.map((process) => [process.pid, process])),
    cwdOf,
    kinds: new Map(),
    roots: roots.toSorted((first, second) => second.length - first.length),
    worktrees: new Map(),
  };

  const use: IntervalUse = { kinds: new Map(), others: new Map(), worktrees: new Map() };

  for (const process of after) {
    const previous = before.get(process.pid);

    // A new process, or a reused PID, used all of its CPU time since the last sample.
    const usedMs =
      previous && previous.cpuMs <= process.cpuMs ? process.cpuMs - previous.cpuMs : process.cpuMs;

    if (usedMs > 0) {
      const kind = kindOf(resolver, process.pid);
      addTo(use.kinds, kind, usedMs);

      if (isUnnamedKind(kind)) {
        addTo(use.others, describeCommand(process.command), usedMs);
      }

      const worktree = busyWorktreeOf(resolver, process, usedMs);

      if (worktree) {
        const perKind = use.worktrees.get(worktree) ?? new Map<string, number>();
        addTo(perKind, kind, usedMs);
        use.worktrees.set(worktree, perKind);
      }
    }
  }

  return use;
}

export function parseProcessList(output: string): ProcessSample[] {
  return output.split("\n").flatMap((line) => {
    const match = /^\s*(?<pid>\d+)\s+(?<ppid>\d+)\s+(?<time>\S+)\s+(?<command>.*)$/u.exec(
      line,
    )?.groups;

    const cpuMs = match ? parseElapsedMs(match.time ?? "") : undefined;

    return match && cpuMs !== undefined
      ? [{ command: match.command ?? "", cpuMs, pid: Number(match.pid), ppid: Number(match.ppid) }]
      : [];
  });
}

const GIGABYTES_PER_UNIT = new Map([
  ["K", 1 / 1024 ** 2],
  ["M", 1 / 1024],
  ["G", 1],
]);

/** Reads `top -stats pid,mem`, whose sizes look like `7407M+`: the sign says how it changed. */
export function parseFootprints(output: string): Map<number, number> {
  return new Map(
    output.split("\n").flatMap((line) => {
      const match = /^(?<pid>\d+)\*?\s+(?<size>\d+)(?<unit>[KMG])[+-]?\s*$/u.exec(line)?.groups;
      const scale = GIGABYTES_PER_UNIT.get(match?.unit ?? "");
      return match && scale ? [[Number(match.pid), Number(match.size) * scale] as const] : [];
    }),
  );
}
