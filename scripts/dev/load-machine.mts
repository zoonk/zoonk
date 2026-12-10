// The load recorder runs detached from the checkout that started it, so it imports only from Node.
import { spawnSync } from "node:child_process";
import { readlinkSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";
import { type ProcessSample, parseProcessList } from "./load-sample.mts";

const MEGABYTE = 1024 ** 2;
const GIGABYTE = 1024 ** 3;
// `ps` lists every process with its full command line; a busy machine's list passes Node's 1 MB default.
const PS_OUTPUT_BYTES = 100 * MEGABYTE;
const repository = path.resolve(import.meta.dirname, "..", "..");

export function readProcesses(): ProcessSample[] {
  const columns =
    process.platform === "darwin"
      ? ["-axo", "pid=,ppid=,time=,rss=,command="]
      : ["-eo", "pid=,ppid=,time=,rss=,args="];

  const result = spawnSync("ps", columns, { encoding: "utf8", maxBuffer: PS_OUTPUT_BYTES });
  return parseProcessList(result.stdout ?? "");
}

export function readCwd(pid: number): string | undefined {
  if (process.platform === "linux") {
    try {
      return readlinkSync(`/proc/${pid}/cwd`);
    } catch {
      return undefined;
    }
  }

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
};

export function readMemoryCounters(): MemoryCounters {
  if (process.platform !== "darwin") {
    return {};
  }

  const swap = spawnSync("sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" }).stdout ?? "";
  const vmStat = spawnSync("vm_stat", { encoding: "utf8" }).stdout ?? "";
  const swapUsedMb = /used = (?<mb>[\d.]+)M/u.exec(swap)?.groups?.mb;
  const pageSize = Number(/page size of (?<bytes>\d+) bytes/u.exec(vmStat)?.groups?.bytes);
  const compressor = /Pages occupied by compressor:\s+(?<pages>\d+)/u.exec(vmStat)?.groups?.pages;
  const compressions = /Compressions:\s+(?<count>\d+)/u.exec(vmStat)?.groups?.count;

  return {
    compressedGb: compressor && pageSize ? (Number(compressor) * pageSize) / GIGABYTE : undefined,
    compressions: compressions ? Number(compressions) : undefined,
    pageBytes: pageSize || undefined,
    swapGb: swapUsedMb ? (Number(swapUsedMb) * MEGABYTE) / GIGABYTE : undefined,
  };
}
