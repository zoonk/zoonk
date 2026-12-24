import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { computeJobCores, computeQueueSlots } from "./queue.mts";

const QUEUE_SCRIPT = join(import.meta.dirname, "queue.mts");
const ABANDONED_AGE_MS = 660_000;
const SPAWNING_TEST_TIMEOUT_MS = 60_000;
const WAITING_CHECK_MS = 3000;
const SIMULTANEOUS_JOBS = 6;
const directories: string[] = [];

function createDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "zoonk-queue-"));
  directories.push(directory);
  return directory;
}

function runQueuedJob({
  directory,
  id,
  log,
  slots,
}: {
  directory: string;
  id: number;
  log: string;
  slots: number;
}): Promise<number | null> {
  const job = `
    const { appendFileSync } = require("node:fs");
    appendFileSync(${JSON.stringify(log)}, "start ${id}\\n");
    setTimeout(() => appendFileSync(${JSON.stringify(log)}, "end ${id}\\n"), 1000);
  `;

  const { CI: _ci, ZOONK_QUEUE_TICKET: _ticket, ...environment } = process.env;

  const child = spawn(process.execPath, [QUEUE_SCRIPT, "node", "--eval", job], {
    env: {
      ...environment,
      ZOONK_QUEUE_DIR: join(directory, "queue"),
      ZOONK_QUEUE_SLOTS: String(slots),
    },
    stdio: "ignore",
  });

  return new Promise((resolve) => {
    child.once("exit", resolve);
  });
}

function readEvents(log: string): string[] {
  return readFileSync(log, "utf8").trim().split("\n");
}

function getMostAtOnce(events: string[]): number {
  return events.reduce(
    (state, event) => {
      const running = state.running + (event.startsWith("start") ? 1 : -1);
      return { most: Math.max(state.most, running), running };
    },
    { most: 0, running: 0 },
  ).most;
}

function writeTicket({
  age = 0,
  directory,
  named = "0000000000000",
  pid,
}: {
  age?: number;
  directory: string;
  named?: string;
  pid: number;
}): string {
  const ticket = join(directory, `${named}-${pid}`);
  const modified = new Date(Date.now() - age);
  writeFileSync(ticket, "");
  utimesSync(ticket, modified, modified);
  return ticket;
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

describe("pnpm dev:queue", { timeout: SPAWNING_TEST_TIMEOUT_MS }, () => {
  it("keeps the limit when jobs arrive at the same moment", async () => {
    const directory = createDirectory();
    const log = join(directory, "events.log");

    const jobs = Array.from({ length: SIMULTANEOUS_JOBS }, (_, id) =>
      runQueuedJob({ directory, id, log, slots: 2 }),
    );

    await expect(Promise.all(jobs)).resolves.toStrictEqual(
      Array.from({ length: SIMULTANEOUS_JOBS }, () => 0),
    );

    expect(getMostAtOnce(readEvents(log))).toBe(2);
  });

  it("lets a ticket that appeared first go first, whatever time its name says", async () => {
    const directory = createDirectory();
    const log = join(directory, "events.log");
    const queue = join(directory, "queue");
    mkdirSync(queue);
    const earlier = writeTicket({ directory: queue, named: "9999999999999", pid: process.pid });
    const job = runQueuedJob({ directory, id: 0, log, slots: 1 });

    await sleep(WAITING_CHECK_MS);

    expect(existsSync(log)).toBe(false);

    rmSync(earlier);

    await expect(job).resolves.toBe(0);
    expect(readEvents(log)).toContain("start 0");
  });

  it("lets a job that usually ends soon pass a long one that is still waiting", async () => {
    const directory = createDirectory();
    const log = join(directory, "events.log");
    const queue = join(directory, "queue");
    const logDirectory = join(directory, "logs");
    const at = new Date().toISOString();
    mkdirSync(queue);
    mkdirSync(logDirectory);

    writeFileSync(
      join(logDirectory, `queue-${at.slice(0, 10)}.jsonl`),
      [600, 5]
        .flatMap((ranSec, id) => {
          const turn = { at, command: `sh -c echo ${id} >> "$LOG"`, ranSec, waitedSec: 0 };
          return [turn, turn, turn].map((record) => `${JSON.stringify(record)}\n`);
        })
        .join(""),
    );

    const running = writeTicket({ directory: queue, pid: process.pid });

    const start = (id: number) => {
      const { CI: _ci, ZOONK_QUEUE_TICKET: _ticket, ...environment } = process.env;

      const child = spawn(process.execPath, [QUEUE_SCRIPT, "sh", "-c", `echo ${id} >> "$LOG"`], {
        env: {
          ...environment,
          LOG: log,
          ZOONK_QUEUE_DIR: queue,
          ZOONK_QUEUE_LOG_DIR: logDirectory,
          ZOONK_QUEUE_SLOTS: "1",
        },
        stdio: "ignore",
      });

      return new Promise((resolve) => {
        child.once("exit", resolve);
      });
    };

    const long = start(0);
    await sleep(WAITING_CHECK_MS);
    const places = readdirSync(queue).filter((name) => !running.endsWith(name));
    const short = start(1);
    await sleep(WAITING_CHECK_MS);

    expect(existsSync(log)).toBe(false);

    // A name used again could be removed by a process that saw it disappear, and free a taken turn.
    expect(places).toHaveLength(1);
    expect(readdirSync(queue)).toHaveLength(3);
    expect(readdirSync(queue)).not.toContain(places[0]);

    rmSync(running);
    await Promise.all([long, short]);

    expect(readEvents(log)).toStrictEqual(["1", "0"]);
  });

  it("frees the turns of a job that died and of a reused PID that stopped its heartbeat", async () => {
    const directory = createDirectory();
    const log = join(directory, "events.log");
    const queue = join(directory, "queue");
    const finished = spawnSync(process.execPath, ["--eval", ""]);
    mkdirSync(queue);

    writeTicket({ directory: queue, pid: finished.pid });
    writeTicket({ age: ABANDONED_AGE_MS, directory: queue, pid: process.pid });

    await expect(runQueuedJob({ directory, id: 0, log, slots: 1 })).resolves.toBe(0);
    expect(readEvents(log)).toContain("start 0");
  });

  it("sends a whole suite to GitHub when every turn is taken, and runs a narrowed or uncrowded one here", () => {
    const directory = createDirectory();
    const queue = join(directory, "queue");
    const manifest = join(directory, "package.json");
    const declared = "node scripts/dev/queue.mts --github ci.yml turbo test";
    mkdirSync(queue);
    writeTicket({ directory: queue, pid: process.pid });
    writeFileSync(manifest, JSON.stringify({ scripts: { test: declared } }));

    const {
      CI: _ci,
      ZOONK_QUEUE_TICKET: _ticket,
      npm_lifecycle_event: _event,
      npm_lifecycle_script: _script,
      npm_package_json: _manifest,
      ...environment
    } = process.env;

    const runSuite = ({ script = declared, slots = 1 }: { script?: string; slots?: number }) =>
      spawnSync(
        process.execPath,
        [QUEUE_SCRIPT, "--github", "ci.yml", "node", "--eval", "console.log('ran')"],
        {
          cwd: directory,
          encoding: "utf8",
          env: {
            ...environment,
            ZOONK_QUEUE_DIR: queue,
            ZOONK_QUEUE_SLOTS: String(slots),
            npm_lifecycle_event: "test",
            npm_lifecycle_script: script,
            npm_package_json: manifest,
          },
          timeout: WAITING_CHECK_MS,
        },
      );

    const busy = runSuite({});

    expect(busy.status).toBe(75);
    expect(busy.stdout).toBe("");
    expect(busy.stderr).toContain("gh workflow run ci.yml --ref <branch>");
    expect(readdirSync(queue)).toHaveLength(1);

    expect(runSuite({ slots: 2 }).stdout.trim()).toBe("ran");

    const narrowed = runSuite({ script: `${declared} --filter api` });

    expect(narrowed.status).toBeNull();
    expect(narrowed.stderr).toContain("Waiting for a turn");
  });

  it("runs a queued step inside a queued job from its own folder", () => {
    const directory = createDirectory();
    const inner = join(directory, "inner");
    mkdirSync(inner);
    const { CI: _ci, ZOONK_QUEUE_TICKET: _ticket, ...environment } = process.env;
    const nested = `cd ${JSON.stringify(inner)} && ${JSON.stringify(process.execPath)} ${JSON.stringify(QUEUE_SCRIPT)} pwd`;

    // How `pnpm dev:queue make -C apps/apple …` reaches the Makefile's own queued step.
    const { stdout } = spawnSync(process.execPath, [QUEUE_SCRIPT, "sh", "-c", nested], {
      cwd: directory,
      encoding: "utf8",
      env: {
        ...environment,
        INIT_CWD: directory,
        ZOONK_QUEUE_DIR: join(directory, "queue"),
        npm_lifecycle_event: "dev:queue",
      },
    });

    expect(realpathSync(stdout.trim())).toBe(realpathSync(inner));
  });

  it("caps queue slots by both memory and cores, sets ZOONK_QUEUE_CORES, and logs turns", () => {
    const GiB = 1024 ** 3;

    expect(computeQueueSlots({ cpus: 16, memoryBytes: 64 * GiB, override: undefined })).toBe(2);
    expect(computeQueueSlots({ cpus: 16, memoryBytes: 24 * GiB, override: undefined })).toBe(1);
    expect(computeQueueSlots({ cpus: 32, memoryBytes: 128 * GiB, override: undefined })).toBe(4);
    expect(computeQueueSlots({ cpus: 16, memoryBytes: 64 * GiB, override: "3" })).toBe(3);

    expect(computeJobCores({ cpus: 16, override: undefined, slots: 2 })).toBe(6);
    expect(computeJobCores({ cpus: 8, override: undefined, slots: 2 })).toBe(4);
    expect(computeJobCores({ cpus: 16, override: "5", slots: 2 })).toBe(5);

    const directory = createDirectory();
    const queue = join(directory, "queue");
    const logDir = join(directory, "logs");
    const { CI: _ci, ZOONK_QUEUE_CORES: _cores, ZOONK_QUEUE_TICKET: _ticket, ...env } = process.env;

    const result = spawnSync(
      process.execPath,
      [QUEUE_SCRIPT, "node", "--eval", "console.log(process.env.ZOONK_QUEUE_CORES)"],
      {
        cwd: directory,
        encoding: "utf8",
        env: {
          ...env,
          ZOONK_QUEUE_DIR: queue,
          ZOONK_QUEUE_LOG_DIR: logDir,
          ZOONK_QUEUE_SLOTS: "2",
        },
      },
    );

    expect(result.status).toBe(0);
    expect(Number(result.stdout.trim())).toBeGreaterThan(0);

    const files = readdirSync(logDir).filter((name) =>
      /^queue-\d{4}-\d{2}-\d{2}\.jsonl$/u.test(name),
    );

    expect(files).toHaveLength(1);

    const lines = readFileSync(join(logDir, files[0] ?? ""), "utf8")
      .trim()
      .split("\n");

    const event = JSON.parse(lines[0] ?? "{}") as { command: string; exit: number; slots: number };

    expect(lines).toHaveLength(1);
    expect(event.slots).toBe(2);
    expect(event.exit).toBe(0);
    expect(event.command).toContain("node");
  });
});
