import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError, usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";
import { type ApiRequest } from "./http.ts";

const LESSON_ID = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/giu;
const PROPOSAL_FILE = /^proposal-\d+\.json$/u;
const PATH = "/staff/lesson-activity-jobs";
const POLL_MS = 5000;
const CHECKS_PER_RESUME = 12;

type SendRequest = (request: ApiRequest) => Promise<Record<string, unknown>>;

type JobProgress = {
  id: string;
  endedAt: string | null;
  total: number;
  counts: Record<string, number>;
  proposals: number;
};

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

function readJob(body: Record<string, unknown>): JobProgress {
  const { job } = body;

  if (
    !isJsonObject(job) ||
    typeof job.id !== "string" ||
    typeof job.lessons !== "number" ||
    typeof job.proposals !== "number" ||
    !Number.isSafeInteger(job.proposals) ||
    job.proposals < 0 ||
    !isJsonObject(job.counts) ||
    (job.endedAt !== null && typeof job.endedAt !== "string")
  ) {
    throw new CliError(`Unexpected response from the API: ${JSON.stringify(body)}`);
  }

  return {
    counts: Object.fromEntries(
      Object.entries(job.counts).map(([status, count]) => [status, Number(count)]),
    ),
    endedAt: job.endedAt,
    id: job.id,
    proposals: job.proposals,
    total: job.lessons,
  };
}

function describe(job: JobProgress): string {
  const { drafted = 0, failed = 0, queued = 0, running = 0, skipped = 0 } = job.counts;
  const left = queued + running;

  return `Job ${job.id}: ${drafted} drafted, ${skipped} skipped, ${failed} failed${left > 0 ? `, ${left} left` : ""} of ${job.total} lessons.`;
}

async function followJob({
  body,
  log,
  send,
}: {
  body: Record<string, unknown>;
  log: (line: string) => void;
  send: SendRequest;
}) {
  let job = readJob(body);
  const jobPath = `${PATH}/${encodeURIComponent(job.id)}`;
  let last = describe(job);
  log(`${last} Follow it again with --resume ${job.id}.`);

  for (let check = 1; ; check += 1) {
    if (!job.endedAt) {
      // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
      await sleep(POLL_MS);
    }

    const resume = !job.endedAt && check % CHECKS_PER_RESUME === 0;

    const request = resume
      ? send({ body: {}, method: "POST", path: jobPath })
      : send({ method: "GET", path: jobPath });

    // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
    const status = await request;
    job = readJob(status);

    const summary = describe(job);

    if (summary !== last) {
      last = summary;
      log(last);
    }

    if (!resume && job.endedAt) {
      return { job, jobPath, status };
    }
  }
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
  send,
}: {
  command: LessonActivitiesCommand;
  log?: (line: string) => void;
  send: SendRequest;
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

  const { job, jobPath, status } = await followJob({ body: started, log, send });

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
