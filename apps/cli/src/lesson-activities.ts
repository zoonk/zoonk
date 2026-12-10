import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";
import { type StaffJobProgress, type StaffJobRequest, followStaffJob } from "./staff-job.ts";

const LESSON_ID = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/giu;
const PROPOSAL_FILE = /^proposal-\d+\.json$/u;
const PATH = "/staff/lesson-activity-jobs";

export type LessonActivitiesCommand = { name: "lessonActivities"; out: string } & (
  | { lessonIds: string[]; kind?: "tip" }
  | { jobId: string }
);

function readIdsFile(path: string): string[] {
  try {
    return readFileSync(path, "utf8").match(LESSON_ID) ?? [];
  } catch {
    throw usageError(`Can't read ${path}.`);
  }
}

export function lessonActivitiesCommand(
  args: string[],
  { "ids-file": idsFile, out, resume }: { "ids-file"?: string; out?: string; resume?: string },
  kind?: "tip",
): LessonActivitiesCommand {
  const command = kind === "tip" ? "staff lesson-tips" : "staff lesson-activities";
  const usage = commandUsage(command);

  if (!out) {
    throw usageError(`"${command}" needs --out <dir> for its proposal files: ${usage}`);
  }

  if (resume !== undefined) {
    if (args.length > 0 || idsFile !== undefined) {
      throw usageError(`--resume follows a job you started: give it no lesson ids. ${usage}`);
    }

    return { jobId: resume, name: "lessonActivities", out };
  }

  const lessonIds = [...args, ...(idsFile === undefined ? [] : readIdsFile(idsFile))];

  if (lessonIds.length === 0) {
    throw usageError(`Name the lessons, or --resume a job: ${usage}`);
  }

  return { ...(kind && { kind }), lessonIds, name: "lessonActivities", out };
}

function describe(job: StaffJobProgress): string {
  const { drafted = 0, failed = 0, queued = 0, running = 0, skipped = 0 } = job.counts;
  const left = queued + running;

  return `Job ${job.id}: ${drafted} drafted, ${skipped} skipped, ${failed} failed${left > 0 ? `, ${left} left` : ""} of ${job.total} lessons.`;
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Starts or rejoins the job that drafts the lessons, follows it until it ends, and writes its drafts
 * to `out` as proposal files of at most 250 fixes. Prints why each lesson was skipped or failed, and
 * which drafts it left out because their lesson changed since.
 */
export async function runLessonActivities({
  command,
  log = (line) => process.stderr.write(`${line}\n`),
  pollMs,
  send,
}: {
  command: LessonActivitiesCommand;
  log?: (line: string) => void;
  pollMs?: number;
  send: StaffJobRequest;
}): Promise<Record<string, unknown>> {
  const started =
    "jobId" in command
      ? await send({
          body: {},
          method: "POST",
          path: `${PATH}/${encodeURIComponent(command.jobId)}`,
        })
      : await send({
          body: { ...(command.kind && { kind: command.kind }), lessonIds: command.lessonIds },
          method: "POST",
          path: PATH,
        });

  const { job, jobPath, status } = await followStaffJob({
    body: started,
    describe,
    firstLine: (progress) => `${describe(progress)} Follow it again with --resume ${progress.id}.`,
    log,
    path: PATH,
    pollMs,
    send,
    unit: "lessons",
  });

  mkdirSync(command.out, { recursive: true });

  // A page whose drafts all went stale since an earlier export must not leave its old file behind.
  for (const file of readdirSync(command.out)) {
    if (PROPOSAL_FILE.test(file)) {
      rmSync(join(command.out, file));
    }
  }

  const pages = await Promise.all(
    Array.from({ length: job.proposals }, (_, index) =>
      send({ method: "GET", path: `${jobPath}/proposals/${index + 1}` }),
    ),
  );

  const files = pages.flatMap((body, index) => {
    const proposal = isJsonObject(body.proposal) ? body.proposal : {};

    if (asList(proposal.fixes).length === 0) {
      return [];
    }

    const file = join(command.out, `proposal-${index + 1}.json`);
    writeFileSync(file, `${JSON.stringify(proposal, null, 2)}\n`);
    return [file];
  });

  return {
    failed: status.failed,
    job: status.job,
    proposals: files,
    skipped: status.skipped,
    stale: pages.flatMap((body) => asList(body.stale)),
  };
}
