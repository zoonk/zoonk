import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  type MinuteRecord,
  formatLoadReport,
  readMinuteRecords,
  readQueueRecords,
  summarizeLoad,
} from "./load-report.mts";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

function minute(at: string, overrides: Partial<MinuteRecord> = {}): MinuteRecord {
  return {
    at,
    cores: 16,
    cpu: { idle: 480, system: 120, user: 360 },
    kinds: {},
    load: 12,
    memory: { compressedMbPerSecond: 20, freeGb: 8, swapGb: 4 },
    others: {},
    residentGb: { "ios-simulator": 10 },
    seconds: 60,
    worktrees: {},
    ...overrides,
  };
}

describe("load-report concurrency and queue telemetry", () => {
  it("counts parallel checkout builds, separates busy refusals, and reads dated queue logs separately", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "zoonk-load-report-"));
    directories.push(directory);

    writeFileSync(
      path.join(directory, "2026-12-18.jsonl"),
      [
        JSON.stringify(
          minute("2026-12-18T01:01:00.000Z", {
            kinds: { "web-build": 10 },
            load: 6,
            memory: { compressedMbPerSecond: 4, freeGb: 16, swapGb: 2 },
          }),
        ),
        JSON.stringify(
          minute("2026-12-18T01:02:00.000Z", {
            kinds: { "web-build": 140 },
            load: 24,
            memory: { compressedMbPerSecond: 90, freeGb: 4, swapGb: 12 },
            worktrees: { "/tmp/wt-a": { "web-build": 70 }, "/tmp/wt-b": { "web-build": 70 } },
          }),
        ),
      ].join("\n"),
    );

    writeFileSync(
      path.join(directory, "queue-2026-12-18.jsonl"),
      [
        JSON.stringify({
          at: "2026-12-18T01:05:00.000Z",
          command: "turbo build",
          cores: 6,
          exit: 0,
          ranSec: 60,
          slots: 2,
          waitedSec: 0,
        }),
        JSON.stringify({
          at: "2026-12-18T01:10:00.000Z",
          command: "turbo test",
          cores: 6,
          deferred: "vitest.yml",
          exit: 75,
          slots: 2,
          waitedSec: 0,
        }),
        JSON.stringify({
          at: "2026-12-18T01:15:00.000Z",
          command: "xcodebuild",
          cores: 6,
          exit: 0,
          ranSec: 120,
          slots: 2,
          waitedSec: 60,
        }),
      ].join("\n"),
    );

    const since = new Date("2026-12-18T01:00:00.000Z");
    const until = new Date("2026-12-18T02:00:00.000Z");

    const records = readMinuteRecords({ directory, since });
    const queueRecords = readQueueRecords({ directory, since });
    const summary = summarizeLoad({ queueRecords, records, since, until });

    if (!summary) {
      throw new Error("Expected load summary");
    }

    expect(records).toHaveLength(2);

    expect(summary.concurrency).toStrictEqual([
      { compressedMbPerSecond: 4, count: 0, load: 6, minutes: 1 },
      { compressedMbPerSecond: 90, count: 2, load: 24, minutes: 1 },
    ]);

    expect(summary.queue).toStrictEqual({
      deferred: 1,
      medianWaitSec: 30,
      p95WaitSec: 60,
      ranMinutes: 3,
      turns: 2,
    });

    const formatted = formatLoadReport({ describe: (worktree) => worktree, hours: 1, summary });

    expect(formatted).toContain("Build activity per minute (active checkout builds)");
    expect(formatted).toContain("0 builds  (1 min): load 6.0, 4 MB/s compressed");
    expect(formatted).toContain("2 builds  (1 min): load 24.0, 90 MB/s compressed");
    expect(formatted).toContain("2 turns (1 busy/deferred), median wait 30.0s, p95 60.0s");
  });

  it("stays backward compatible when queue logs do not exist", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "zoonk-load-empty-"));
    directories.push(directory);
    const since = new Date("2026-12-18T01:00:00.000Z");
    const until = new Date("2026-12-18T02:00:00.000Z");

    const queueRecords = readQueueRecords({ directory, since });

    const summary = summarizeLoad({
      queueRecords,
      records: [minute("2026-12-18T01:05:00.000Z")],
      since,
      until,
    });

    if (!summary) {
      throw new Error("Expected load summary");
    }

    expect(queueRecords).toStrictEqual([]);
    expect(summary.queue).toBeUndefined();

    const formatted = formatLoadReport({ describe: (worktree) => worktree, hours: 1, summary });

    expect(formatted).not.toContain("Build queue");
  });
});
