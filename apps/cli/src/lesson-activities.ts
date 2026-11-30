import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { type ApiRequest } from "./args.ts";
import { CliError, usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";

const LESSON_ID = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/giu;
const POLL_MS = 5000;
const PATH = "/staff/lesson-activities";

export type LessonActivitiesCommand = { name: "lessonActivities"; out: string } & (
  | { lessonIds: string[] }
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
): LessonActivitiesCommand {
  const usage = commandUsage("staff lesson-activities");

  if (!out) {
    throw usageError(
      `"staff lesson-activities" needs --out <dir> for its proposal files: ${usage}`,
    );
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

  return { lessonIds, name: "lessonActivities", out };
}

type Send = (request: ApiRequest) => Promise<Record<string, unknown>>;

type Job = {
  id: string;
  endedAt: string | null;
  lessons: number;
  counts: Record<string, number>;
  proposals: number;
};

function readJob(body: Record<string, unknown>): Job {
  const { job } = body;

  if (
    !isJsonObject(job) ||
    typeof job.id !== "string" ||
    typeof job.lessons !== "number" ||
    typeof job.proposals !== "number" ||
    !isJsonObject(job.counts)
  ) {
    throw new CliError(`Unexpected response from the API: ${JSON.stringify(body)}`);
  }

  return {
    counts: Object.fromEntries(
      Object.entries(job.counts).map(([status, count]) => [status, Number(count)]),
    ),
    endedAt: typeof job.endedAt === "string" ? job.endedAt : null,
    id: job.id,
    lessons: job.lessons,
    proposals: job.proposals,
  };
}

function describe(job: Job): string {
  const { drafted = 0, failed = 0, queued = 0, running = 0, skipped = 0 } = job.counts;
  const left = queued + running;

  return `Job ${job.id}: ${drafted} drafted, ${skipped} skipped, ${failed} failed${left > 0 ? `, ${left} left` : ""} of ${job.lessons} lessons.`;
}

/**
 * Starts or rejoins the job that drafts the lessons, follows it until it ends, and writes its drafts
 * to `out` as proposal files of at most 250 fixes. Prints why each lesson was skipped or failed.
 */
export async function runLessonActivities({
  command,
  log = (line) => process.stderr.write(`${line}\n`),
  pollMs = POLL_MS,
  send,
}: {
  command: LessonActivitiesCommand;
  log?: (line: string) => void;
  pollMs?: number;
  send: Send;
}): Promise<Record<string, unknown>> {
  let job =
    "jobId" in command
      ? readJob(await send({ method: "GET", path: `${PATH}/${command.jobId}` }))
      : readJob(await send({ body: { lessonIds: command.lessonIds }, method: "POST", path: PATH }));

  log(`${describe(job)} Follow it again with --resume ${job.id}.`);
  let last = describe(job);

  while (!job.endedAt) {
    // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
    await sleep(pollMs);
    // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
    job = readJob(await send({ method: "GET", path: `${PATH}/${job.id}` }));

    if (describe(job) !== last) {
      last = describe(job);
      log(last);
    }
  }

  const ended = await send({ method: "GET", path: `${PATH}/${job.id}` });
  mkdirSync(command.out, { recursive: true });

  const files = await Promise.all(
    Array.from({ length: job.proposals }, async (_, index) => {
      const page = index + 1;
      const body = await send({ method: "GET", path: `${PATH}/${job.id}/proposals/${page}` });
      const file = join(command.out, `proposal-${page}.json`);
      writeFileSync(file, `${JSON.stringify(body.proposal, null, 2)}\n`);
      return file;
    }),
  );

  return { failed: ended.failed, job: ended.job, proposals: files, skipped: ended.skipped };
}
