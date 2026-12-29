// The load recorder runs detached from the checkout that started it, so it imports only from Node.
// It runs on macOS only: its lock is macOS's, and these readers use macOS tools.
import { spawnSync } from "node:child_process";
import { cpus } from "node:os";
import path from "node:path";
import { type ProcessSample, parseFootprints, parseProcessList } from "./load-sample.mts";

const MEGABYTE = 1024 ** 2;
const GIGABYTE = 1024 ** 3;
// `ps` lists every process with its full command line; a busy machine's list passes Node's 1 MB default.
const PS_OUTPUT_BYTES = 100 * MEGABYTE;
const repository = path.resolve(import.meta.dirname, "..", "..");

/** Nothing when `ps` fails, so a missed sample never becomes the baseline the next one counts from. */
export function readProcesses(): ProcessSample[] | undefined {
  const result = spawnSync("ps", ["-axo", "pid=,ppid=,time=,command="], {
    encoding: "utf8",
    maxBuffer: PS_OUTPUT_BYTES,
  });

  const processes = result.status === 0 ? parseProcessList(result.stdout) : [];
  return processes.length > 0 ? processes : undefined;
}

/**
 * The memory each process holds, in GB by PID: macOS's footprint, the number Activity Monitor shows.
 * `ps` leaves out what macOS compressed or swapped, which on a full machine is most of an idle job's.
 * Nothing when `top` fails, so a missed reading never counts as no memory.
 */
export function readFootprints(): Map<number, number> | undefined {
  const result = spawnSync("top", ["-l", "1", "-stats", "pid,mem"], { encoding: "utf8" });
  const footprints = parseFootprints(result.stdout ?? "");
  return footprints.size > 0 ? footprints : undefined;
}

export function readCwd(pid: number): string | undefined {
  const result = spawnSync("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], {
    encoding: "utf8",
  });

  return (result.stdout ?? "")
    .split("\n")
    .find((line) => line.startsWith("n"))
    ?.slice(1);
}

export function readWorktreeRoots(): string[] | undefined {
  const result = spawnSync("git", ["-C", repository, "worktree", "list", "--porcelain"], {
    encoding: "utf8",
  });

  return result.status === 0
    ? result.stdout
        .split("\n")
        .filter((line) => line.startsWith("worktree "))
        .map((line) => line.slice("worktree ".length))
    : undefined;
}

export type CpuTimes = { idle: number; system: number; user: number };

export function readCpuTimes(): CpuTimes {
  return cpus().reduce(
    (total, { times }) => ({
      idle: total.idle + times.idle,
      system: total.system + times.sys + times.irq,
      user: total.user + times.user + times.nice,
    }),
    { idle: 0, system: 0, user: 0 },
  );
}

export type MemoryCounters = {
  compressedGb?: number;
  compressions?: number;
  pageBytes?: number;
  swapGb?: number;
  /** What programs hold in memory and can't be dropped, the compressor's share included. */
  usedGb?: number;
};

export function readMemoryCounters(): MemoryCounters {
  const swap = spawnSync("sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" }).stdout ?? "";
  const vmStat = spawnSync("vm_stat", { encoding: "utf8" }).stdout ?? "";
  const swapUsedMb = /used = (?<mb>[\d.]+)M/u.exec(swap)?.groups?.mb;
  const pageSize = Number(/page size of (?<bytes>\d+) bytes/u.exec(vmStat)?.groups?.bytes);

  const [anonymous, wired, compressor] = [
    "Anonymous pages",
    "Pages wired down",
    "Pages occupied by compressor",
  ].map((name) => new RegExp(`${name}:\\s+(?<pages>\\d+)`, "u").exec(vmStat)?.groups?.pages);

  const compressions = /Compressions:\s+(?<count>\d+)/u.exec(vmStat)?.groups?.count;

  return {
    compressedGb: compressor && pageSize ? (Number(compressor) * pageSize) / GIGABYTE : undefined,
    compressions: compressions ? Number(compressions) : undefined,
    pageBytes: pageSize || undefined,
    swapGb: swapUsedMb ? (Number(swapUsedMb) * MEGABYTE) / GIGABYTE : undefined,
    usedGb:
      anonymous && wired && compressor && pageSize
        ? ((Number(anonymous) + Number(wired) + Number(compressor)) * pageSize) / GIGABYTE
        : undefined,
  };
}
