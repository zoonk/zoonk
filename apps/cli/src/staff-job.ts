import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { type ApiRequest } from "./args.ts";
import { CliError } from "./errors.ts";

export const STAFF_JOB_POLL_MS = 5000;
const CHECKS_PER_RESUME = 12;

export type StaffJobRequest = (request: ApiRequest) => Promise<Record<string, unknown>>;

export type StaffJobProgress = {
  id: string;
  endedAt: string | null;
  total: number;
  counts: Record<string, number>;
  proposals: number;
};

function readJob(body: Record<string, unknown>, unit: "clips" | "lessons"): StaffJobProgress {
  const { job } = body;

  if (
    !isJsonObject(job) ||
    typeof job.id !== "string" ||
    typeof job[unit] !== "number" ||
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
    total: job[unit],
  };
}

export async function followStaffJob({
  body,
  describe,
  firstLine = describe,
  log,
  path,
  pollMs = STAFF_JOB_POLL_MS,
  send,
  unit,
}: {
  body: Record<string, unknown>;
  describe: (job: StaffJobProgress) => string;
  firstLine?: (job: StaffJobProgress) => string;
  log: (line: string) => void;
  path: string;
  pollMs?: number;
  send: StaffJobRequest;
  unit: "clips" | "lessons";
}) {
  let job = readJob(body, unit);
  const jobPath = `${path}/${encodeURIComponent(job.id)}`;
  let last = describe(job);
  log(firstLine(job));

  for (let check = 1; ; check += 1) {
    if (!job.endedAt) {
      // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
      await sleep(pollMs);
    }

    const resume = !job.endedAt && check % CHECKS_PER_RESUME === 0;

    const request = resume
      ? send({ body: {}, method: "POST", path: jobPath })
      : send({ method: "GET", path: jobPath });

    // oxlint-disable-next-line no-await-in-loop -- Each check waits for the one before it.
    const status = await request;
    job = readJob(status, unit);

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
