import "server-only";
import { createHash } from "node:crypto";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, asc, count, db, eq, gte, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { logInfo } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonActivitiesJob, TIP_JOB_PREFIX, readJob } from "./_utils/lesson-activity-job";
import { admitStaffJob } from "./_utils/staff-job";
import { getStaffActor } from "./get-staff-actor";
import { StaffInputError, parseStaffInput } from "./input";
import { staffRead } from "./read";

/**
 * Lessons the platform drafts per rolling 24 hours, across staff. A language lesson's activities
 * cost about $0.03, its grammar tip about $0.05 (the writer about $0.006, the lesson check about
 * $0.04), and another lesson's activities about $0.25; at worst (every call retried 4 times on the
 * dearest route) one costs about $2.
 */
export const LESSONS_PER_DAY = 1000;

/** Lessons drafted at once. The writer and the program sandbox also serve learners. */
export const LESSON_ACTIVITY_LANES = 24;

const startSchema = z.strictObject({
  kind: z.enum(["activities", "tip"]).default("activities"),
  lessonIds: z.array(uuidSchema()).min(1).max(LESSONS_PER_DAY),
});

const jobSchema = z.strictObject({ jobId: uuidSchema() });

type ActorFailure = { status: "unauthorized" | "forbidden" | "missingScope" | "error" };

export type StartedLessonActivities =
  | ActorFailure
  | { status: "invalid"; message: string }
  /** `started` claimed the lessons, `joined` is the job that already has them. */
  | { status: "started" | "joined"; job: LessonActivitiesJob }
  /** Another job is drafting. One runs at a time. */
  | { status: "busy"; job: LessonActivitiesJob }
  | { status: "limited"; message: string };

function lessonsKey(lessonIds: readonly string[]): string {
  return createHash("sha256")
    .update([...lessonIds].toSorted().join(","))
    .digest("hex");
}

/** What a day's limit refuses, with when the lessons asked for fit again. */
async function readLimit({
  db: client,
  lessons,
  since,
}: {
  db: TransactionClient;
  lessons: number;
  since: Date;
}): Promise<string | null> {
  const recent = await client
    .select({ createdAt: tables.staffJobs.createdAt, items: count(tables.staffJobItems.targetId) })
    .from(tables.staffJobs)
    .leftJoin(tables.staffJobItems, eq(tables.staffJobItems.jobId, tables.staffJobs.id))
    .where(gte(tables.staffJobs.createdAt, since))
    .groupBy(tables.staffJobs.id)
    .orderBy(asc(tables.staffJobs.createdAt));

  const claimed = recent.reduce((sum, job) => sum + job.items, 0);
  const over = claimed + lessons - LESSONS_PER_DAY;

  if (over <= 0) {
    return null;
  }

  let freed = 0;

  const opens = recent.find((job) => {
    freed += job.items;
    return freed >= over;
  });

  const opensAt = new Date((opens?.createdAt.getTime() ?? Date.now()) + MS_PER_DAY);

  return (
    `Drafting ${lessons} lessons would pass the limit of ${LESSONS_PER_DAY} per 24 hours: ` +
    `${claimed} already started. ${Math.max(0, LESSONS_PER_DAY - claimed)} can start now; ` +
    `room for ${lessons} opens at ${opensAt.toISOString()}.`
  );
}

function admit({
  kind,
  lessonIds,
  proposerId,
}: z.infer<typeof startSchema> & { proposerId: string }) {
  const since = new Date(Date.now() - MS_PER_DAY);

  return admitStaffJob({
    key: `${kind === "tip" ? TIP_JOB_PREFIX : ""}${lessonsKey(lessonIds)}`,
    proposerId,
    reserve: async (client, jobId) => {
      const limit = await readLimit({ db: client, lessons: lessonIds.length, since });

      if (limit) {
        return limit;
      }

      if (lessonIds.length > 0) {
        await client
          .insert(tables.staffJobItems)
          .values(lessonIds.map((targetId, position) => ({ jobId, position, targetId })));
      }

      return null;
    },
  });
}

function logStart({
  actorUserId,
  lessons,
  outcome,
  started,
}: {
  actorUserId: string | null;
  lessons: number;
  outcome: string;
  started: number;
}) {
  logInfo(
    JSON.stringify({
      actorUserId,
      durationMs: Math.round(performance.now() - started),
      event: "staff.lessonActivities",
      lessons,
      outcome,
    }),
  );
}

async function readLessonIds(
  input: unknown,
): Promise<z.infer<typeof startSchema> | { message: string }> {
  const { data, error } = await safeAsync(() => parseStaffInput(startSchema, input));

  if (error instanceof StaffInputError) {
    return { message: error.message };
  }

  if (error || !data) {
    throw error;
  }

  return { ...data, lessonIds: [...new Set(data.lessonIds)] };
}

/**
 * Starts drafting activities or grammar tips for the named lessons, from a CLI login that can
 * propose fixes, and returns the job that drafts them; the API runs its lanes. Rerunning the same
 * lessons joins the job. Nothing changes in the content: a staff person proposes the drafts and
 * another approves them.
 */
export async function startLessonActivitiesJob(input: unknown): Promise<StartedLessonActivities> {
  const started = performance.now();
  const actor = await getStaffActor(STAFF_PROPOSE_SCOPE);

  if (actor.status !== "ready") {
    logStart({
      actorUserId: "userId" in actor ? actor.userId : null,
      lessons: 0,
      outcome: actor.status,
      started,
    });

    return { status: actor.status };
  }

  const read = await readLessonIds(input);

  if ("message" in read) {
    logStart({ actorUserId: actor.userId, lessons: 0, outcome: "invalid", started });
    return { message: read.message, status: "invalid" };
  }

  const admission = await admit({ ...read, proposerId: actor.userId });
  const lessons = read.lessonIds.length;
  logStart({ actorUserId: actor.userId, lessons, outcome: admission.status, started });

  if (admission.status === "limited") {
    return admission;
  }

  const job = await readJob(admission.jobId);
  return job ? { job, status: admission.status } : { status: "error" };
}

/**
 * The job, from a login that can propose fixes, for the API to start any lane that stopped: a lane
 * that died mid-lesson keeps the job open until it runs again.
 */
export async function resumeLessonActivitiesJob(
  input: unknown,
): Promise<
  | ActorFailure
  | { status: "invalid" | "notFound"; message: string }
  | { status: "resumed"; job: LessonActivitiesJob }
> {
  const started = performance.now();
  const actor = await getStaffActor(STAFF_PROPOSE_SCOPE);
  const actorUserId = "userId" in actor ? actor.userId : null;

  if (actor.status !== "ready") {
    logStart({ actorUserId, lessons: 0, outcome: actor.status, started });
    return { status: actor.status };
  }

  const { data, error } = await safeAsync(() => parseStaffInput(jobSchema, input));

  if (error instanceof StaffInputError) {
    return { message: error.message, status: "invalid" };
  }

  if (error || !data) {
    throw error;
  }

  const job = await readJob(data.jobId);

  logStart({
    actorUserId,
    lessons: job?.lessons ?? 0,
    outcome: job ? "resumed" : "notFound",
    started,
  });

  return job
    ? { job, status: "resumed" }
    : { message: "No drafting job with that id.", status: "notFound" };
}

type LessonIssue = { lessonId: string; reason: string | null };

/** A job's progress; once it ended, why each lesson was skipped or failed. */
type JobRead = {
  job: LessonActivitiesJob;
  skipped: (LessonIssue & { findings?: unknown[] })[];
  failed: LessonIssue[];
};

async function readSkippedFindings(items: { source: string | null; targetId: string }[]) {
  const sources = items.flatMap(({ source, targetId }) =>
    source ? [{ base: source, lessonId: targetId }] : [],
  );

  if (sources.length === 0) {
    return new Map<string, unknown[]>();
  }

  const drafts = await db.query.lessonActivityDrafts.findMany({
    columns: { draft: true, lessonId: true },
    where: { OR: sources },
  });

  return new Map(
    drafts.flatMap(({ draft, lessonId }) =>
      isJsonObject(draft) && Array.isArray(draft.findings) ? [[lessonId, draft.findings]] : [],
    ),
  );
}

export function readLessonActivitiesJob(input: unknown) {
  return staffRead<JobRead, z.infer<typeof jobSchema>>({
    call: { verb: "lesson-activities" },
    input,
    run: async ({ jobId }) => {
      const job = await readJob(jobId);

      if (!job) {
        return { message: "No drafting job with that id.", rows: 0, status: "notFound" };
      }

      const unfinished = job.endedAt
        ? await db.query.staffJobItems.findMany({
            columns: { reason: true, source: true, status: true, targetId: true },
            orderBy: { position: "asc" },
            where: { jobId, status: { in: ["skipped", "failed"] } },
          })
        : [];

      const skipped = unfinished.filter(({ status }) => status === "skipped");
      const findings = await readSkippedFindings(skipped);

      return {
        data: {
          failed: unfinished
            .filter(({ status }) => status === "failed")
            .map(({ reason, targetId }) => ({ lessonId: targetId, reason })),
          job,
          skipped: skipped.map(({ reason, targetId }) => ({
            findings: findings.get(targetId),
            lessonId: targetId,
            reason,
          })),
        },
        rows: job.lessons,
      };
    },
    schema: jobSchema,
  });
}
