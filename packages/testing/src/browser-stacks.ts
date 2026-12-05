import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const COMMAND_TIMEOUT_MS = 60_000;
const INSTALL_TIMEOUT_MS = 180_000;
const BUDGET_MS = 360_000;
const MAX_OUTPUT_BYTES = 67_108_864;

const THREADS_SCRIPT = String.raw`for t in /proc/"$1"/task/*; do echo "== thread $(basename "$t") $(cat "$t/comm") $(grep State: "$t/status") wchan=$(cat "$t/wchan")"; cat "$t/stack"; done`;

function textOf(value: unknown) {
  return typeof value === "string" ? value : "";
}

function run(command: string, args: string[], timeout = COMMAND_TIMEOUT_MS) {
  try {
    return execFileSync(command, args, {
      encoding: "utf8",
      maxBuffer: MAX_OUTPUT_BYTES,
      stdio: ["ignore", "pipe", "pipe"],
      timeout,
    });
  } catch (error) {
    const stdout = error && typeof error === "object" && "stdout" in error ? error.stdout : "";
    const stderr = error && typeof error === "object" && "stderr" in error ? error.stderr : "";
    return `${textOf(stdout)}\n[${command} failed] ${textOf(stderr) || String(error)}`;
  }
}

function readProc(path: string) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function descendantsOf(root: number) {
  const children = new Map<number, number[]>();

  for (const line of run("ps", ["-eo", "pid=,ppid="]).split("\n")) {
    const [pid, ppid] = line.trim().split(/\s+/u).map(Number);

    if (pid && ppid) {
      children.set(ppid, [...(children.get(ppid) ?? []), pid]);
    }
  }

  const found: number[] = [];
  const queue = [...(children.get(root) ?? [])];

  while (queue.length > 0) {
    const pid = queue.shift() ?? 0;
    found.push(pid);
    queue.push(...(children.get(pid) ?? []));
  }

  return found;
}

function processType(args: string) {
  return /--type=(?<type>[\w-]+)/u.exec(args)?.groups?.type ?? "browser";
}

function threadsOf(pid: number, timeout: number) {
  return run("sudo", ["-n", "sh", "-c", THREADS_SCRIPT, "sh", String(pid)], timeout);
}

function hasGdb() {
  try {
    execFileSync("sh", ["-c", "command -v gdb"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Only on CI: a stall on a developer's machine never installs packages there. */
function installGdb() {
  if (hasGdb()) {
    return "gdb already installed";
  }

  if (!process.env.CI) {
    return "gdb isn't installed";
  }

  return run(
    "sudo",
    [
      "-n",
      "env",
      "DEBIAN_FRONTEND=noninteractive",
      "apt-get",
      "install",
      "-y",
      "-q",
      "--no-install-recommends",
      "gdb",
    ],
    INSTALL_TIMEOUT_MS,
  );
}

/**
 * Writes what every Chrome process under this run is doing: its threads' kernel stacks, and a gdb
 * backtrace of each renderer's threads. A page Chrome blocks leaves no trace of its own, so this is
 * the only record of where it stopped. Linux only, and the kernel stacks and gdb need passwordless
 * sudo, as on CI runners.
 */
export function writeBrowserStacks(folder: string) {
  if (process.platform !== "linux") {
    return null;
  }

  const deadline = Date.now() + BUDGET_MS;
  /** `execFileSync` reads a timeout of 0 as none, so the last step still gets 1 ms. */
  const left = () => Math.max(1, Math.min(COMMAND_TIMEOUT_MS, deadline - Date.now()));
  mkdirSync(folder, { recursive: true });

  const browsers = descendantsOf(process.pid)
    .map((pid) => ({ args: readProc(`/proc/${pid}/cmdline`).replaceAll("\0", " "), pid }))
    .filter(({ args }) => /chrom/iu.test(args));

  const binary = browsers[0]?.args.split(" ")[0] ?? "chrome";

  writeFileSync(
    join(folder, "processes.txt"),
    [
      run("uptime", []),
      run("free", ["-m"]),
      run("sh", ["-c", '"$1" --version; readelf -n "$1"', "sh", binary]),
      run("ps", [
        "-o",
        "pid,ppid,stat,pcpu,rss,etime,args",
        "-p",
        browsers.map(({ pid }) => pid).join(",") || "0",
      ]),
    ].join("\n"),
  );

  const installed = installGdb();

  for (const { args, pid } of browsers) {
    if (Date.now() >= deadline) {
      break;
    }

    const type = processType(args);

    const parts = [
      `pid ${pid} (${type})`,
      args,
      readProc(`/proc/${pid}/status`),
      "# Executable mappings",
      run("sudo", ["-n", "cat", `/proc/${pid}/maps`], left())
        .split("\n")
        .filter((line) => / r-xp .*\//u.test(line))
        .join("\n"),
      "# Kernel stacks",
      threadsOf(pid, left()),
    ];

    if (type === "renderer" && Date.now() < deadline) {
      parts.push(
        "# gdb",
        installed,
        run(
          "sudo",
          [
            "-n",
            "gdb",
            "--batch",
            "-nx",
            "-p",
            String(pid),
            "-ex",
            "set pagination off",
            "-ex",
            "info threads",
            "-ex",
            "thread apply all bt 60",
            // Chrome's frames don't unwind, so the main thread's raw stack keeps its return addresses.
            "-ex",
            "thread apply 1 x/1024gx $sp",
            "-ex",
            "info sharedlibrary",
          ],
          left(),
        ),
      );
    }

    writeFileSync(join(folder, `${pid}-${type}.txt`), parts.join("\n\n"));
  }

  return folder;
}
