import "server-only";
import { createHash } from "node:crypto";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logInfo } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonActivitiesJob, readJob } from "./_utils/lesson-activity-job";
import { getStaffActor } from "./get-staff-actor";
import { StaffInputError, parseStaffInput } from "./input";
import { staffRead } from "./read";

/**
 * Lessons the platform drafts per rolling 24 hours, across staff. A language lesson costs about
 * $0.03 and another about $0.25; at worst (every call retried 4 times on the dearest route) one
 * costs about $2.
 */
export const LESSONS_PER_DAY = 1000;

/** Lessons drafted at once. The writer and the program sandbox also serve learners. */
export const LESSON_ACTIVITY_LANES = 24;

const startSchema = z.strictObject({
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
  db,
  lessons,
  since,
}: {
  db: TransactionClient;
  lessons: number;
  since: Date;
}): Promise<string | null> {
  const recent = await db.lessonActivityJob.findMany({
    orderBy: { createdAt: "asc" },
    select: { _count: { select: { items: true } }, createdAt: true },
    where: { createdAt: { gte: since } },
  });

  const claimed = recent.reduce((sum, job) => sum + job._count.items, 0);
  const over = claimed + lessons - LESSONS_PER_DAY;

  if (over <= 0) {
    return null;
  }

  let freed = 0;

  const opens = recent.find((job) => {
    freed += job._count.items;
    return freed >= over;
  });

  const opensAt = new Date((opens?.createdAt.getTime() ?? Date.now()) + MS_PER_DAY);

  return (
    `Drafting ${lessons} lessons would pass the limit of ${LESSONS_PER_DAY} per 24 hours: ` +
    `${claimed} already started. ${Math.max(0, LESSONS_PER_DAY - claimed)} can start now; ` +
    `room for ${lessons} opens at ${opensAt.toISOString()}.`
  );
}

type Admission =
  | { status: "started" | "joined" | "busy"; jobId: string }
  | { status: "limited"; message: string };

/**
 * One short transaction, under one lock so two starts take turns: the same staff person's job for
 * the same lessons is joined while it runs, or while it's recent and nothing in it failed (a lost
 * answer to the first start); any other running job makes this one wait; otherwise the lessons count
 * toward the day's limit and the job is claimed, all or nothing.
 */
function admit({ lessonIds, proposerId }: { lessonIds: string[]; proposerId: string }) {
  const key = lessonsKey(lessonIds);
  const since = new Date(Date.now() - MS_PER_DAY);

  return prisma.$transaction(async (db): Promise<Admission> => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('lesson_activity_jobs'))`;

    const same = await db.lessonActivityJob.findFirst({
      orderBy: { createdAt: "desc" },
      select: {
        endedAt: true,
        id: true,
        items: { select: { jobId: true }, take: 1, where: { status: "failed" } },
      },
      where: { createdAt: { gte: since }, key, proposerId },
    });

    if (same && (!same.endedAt || same.items.length === 0)) {
      return { jobId: same.id, status: "joined" };
    }

    const running = await db.lessonActivityJob.findFirst({
      select: { id: true },
      where: { endedAt: null },
    });

    if (running) {
      return { jobId: running.id, status: "busy" };
    }

    const limit = await readLimit({ db, lessons: lessonIds.length, since });

    if (limit) {
      return { message: limit, status: "limited" };
    }

    const job = await db.lessonActivityJob.create({
      data: { key, proposerId },
      select: { id: true },
    });

    await db.lessonActivityJobItem.createMany({
      data: lessonIds.map((lessonId, position) => ({ jobId: job.id, lessonId, position })),
    });

    return { jobId: job.id, status: "started" };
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
): Promise<{ lessonIds: string[] } | { message: string }> {
  const { data, error } = await safeAsync(() => parseStaffInput(startSchema, input));

  if (error instanceof StaffInputError) {
    return { message: error.message };
  }

  if (error || !data) {
    throw error;
  }

  return { lessonIds: [...new Set(data.lessonIds)] };
}

/**
 * Starts drafting the activities each named lesson's skill calls for, from a CLI login that can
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

  const admission = await admit({ lessonIds: read.lessonIds, proposerId: actor.userId });
  const lessons = read.lessonIds.length;
  logStart({ actorUserId: actor.userId, lessons, outcome: admission.status, started });

  if (admission.status === "limited") {
    return admission;
  }

  const job = await readJob(admission.jobId);
  return job ? { job, status: admission.status } : { status: "error" };
}

/** A job's progress; once it ended, why each lesson was skipped or failed. */
type JobRead = {
  job: LessonActivitiesJob;
  skipped: { lessonId: string; reason: string | null }[];
  failed: { lessonId: string; reason: string | null }[];
};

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
        ? await prisma.lessonActivityJobItem.findMany({
            orderBy: { position: "asc" },
            select: { lessonId: true, reason: true, status: true },
            where: { jobId, status: { in: ["skipped", "failed"] } },
          })
        : [];

      return {
        data: {
          failed: unfinished.flatMap((item) => withStatus(item, "failed")),
          job,
          skipped: unfinished.flatMap((item) => withStatus(item, "skipped")),
        },
        rows: job.lessons,
      };
    },
    schema: jobSchema,
  });
}

function withStatus(
  { lessonId, reason, status }: { lessonId: string; reason: string | null; status: string },
  wanted: string,
) {
  return status === wanted ? [{ lessonId, reason }] : [];
}
