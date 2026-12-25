import { spawnSync } from "node:child_process";
import { closeSync, existsSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { tryExclusiveLock } from "./exclusive-lock.mts";
import { readQueueRecords } from "./load-queue.mts";
import { LOAD_DIRECTORY, RECORDER_LOCK, recordLoad, startLoadRecorder } from "./load-record.mts";
import { formatLoadReport, readMinuteRecords, summarizeLoad } from "./load-report.mts";

const HOUR_MS = 60 * 60 * 1000;
const DEFAULT_HOURS = 24;

function isRecording(): boolean {
  const lock = tryExclusiveLock(RECORDER_LOCK);

  if (lock === undefined) {
    return true;
  }

  closeSync(lock);
  return false;
}

function describeWorktree(worktree: string): string {
  const name = path.basename(worktree);

  if (!existsSync(worktree)) {
    return `${name} (removed)`;
  }

  const branch = spawnSync("git", ["-C", worktree, "branch", "--show-current"], {
    encoding: "utf8",
  }).stdout?.trim();

  return branch && branch !== name ? `${name} (${branch})` : name;
}

function report(hours: number): void {
  if (process.platform !== "darwin") {
    process.stdout.write("The load recorder runs on macOS only.\n");
    return;
  }

  const recording = isRecording();

  if (!recording) {
    startLoadRecorder();
  }

  const until = new Date();
  const since = new Date(until.getTime() - hours * HOUR_MS);
  const records = readMinuteRecords({ directory: LOAD_DIRECTORY, since });
  const queueRecords = readQueueRecords({ directory: LOAD_DIRECTORY, since });
  const summary = summarizeLoad({ queueRecords, records, since, until });

  const status = recording
    ? `Recording every minute to ${LOAD_DIRECTORY}.`
    : `The recorder wasn't running; it started now and writes a line a minute to ${LOAD_DIRECTORY}.`;

  process.stdout.write(
    summary
      ? `${formatLoadReport({ describe: describeWorktree, hours, summary })}\n\n${status}\n`
      : `Nothing recorded in the last ${hours} h. ${status}\n`,
  );
}

const { values } = parseArgs({
  options: {
    hours: { default: String(DEFAULT_HOURS), type: "string" },
    record: { type: "boolean" },
  },
});

if (values.record) {
  await recordLoad();
} else {
  report(Number(values.hours) || DEFAULT_HOURS);
}
