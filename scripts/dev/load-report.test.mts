import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  type MinuteRecord,
  formatLoadReport,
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
  it("groups minutes by concurrent active build kinds and summarizes queue turns", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "zoonk-load-report-"));
    directories.push(directory);

    writeFileSync(
      path.join(directory, "queue.jsonl"),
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
          exit: 75,
          offloaded: "vitest.yml",
          slots: 2,
          waitedSec: 12,
        }),
        JSON.stringify({
          at: "2026-12-18T01:15:00.000Z",
          command: "xcodebuild",
          cores: 6,
          exit: 0,
          ranSec: 120,
          slots: 2,
          waitedSec: 30,
        }),
      ].join("\n"),
    );

    const since = new Date("2026-12-18T01:00:00.000Z");
    const until = new Date("2026-12-18T02:00:00.000Z");

    const records = [
      minute("2026-12-18T01:01:00.000Z", {
        kinds: { "web-build": 10 },
        load: 6,
        memory: { compressedMbPerSecond: 4, freeGb: 16, swapGb: 2 },
      }),
      minute("2026-12-18T01:02:00.000Z", {
        kinds: { "android-build": 80, "web-build": 90 },
        load: 24,
        memory: { compressedMbPerSecond: 90, freeGb: 4, swapGb: 12 },
      }),
    ];

    const queueRecords = readQueueRecords({ directory, since });
    const summary = summarizeLoad({ queueRecords, records, since, until });

    if (!summary) {
      throw new Error("Expected load summary");
    }

    expect(summary.concurrency).toStrictEqual([
      { compressedMbPerSecond: 4, count: 0, load: 6, minutes: 1 },
      { compressedMbPerSecond: 90, count: 2, load: 24, minutes: 1 },
    ]);

    expect(summary.queue).toStrictEqual({
      medianWaitSec: 12,
      offloaded: 1,
      p95WaitSec: 30,
      ranMinutes: 3,
      turns: 3,
    });

    const formatted = formatLoadReport({ describe: (worktree) => worktree, hours: 1, summary });

    expect(formatted).toContain("Build overlap (active build kinds per minute)");
    expect(formatted).toContain("0 builds (1 min): load 6.0, 4 MB/s compressed");
    expect(formatted).toContain("2 builds (1 min): load 24.0, 90 MB/s compressed");
    expect(formatted).toContain("3 turns (1 sent to GitHub), median wait 12.0s, p95 30.0s");
  });

  it("stays backward compatible when queue.jsonl does not exist", () => {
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
