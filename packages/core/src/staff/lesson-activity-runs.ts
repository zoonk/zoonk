import "server-only";
import { prisma } from "@zoonk/db";
import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraftState,
  advanceLessonActivitiesDraft,
  saveLessonActivitiesDraft,
} from "../library/lessons/add-lesson-activities";
import { LESSON_ACTIVITY_LANES } from "./lesson-activities";

/** The lanes a job runs: never more than its lessons. */
export async function listLessonActivityLanes(jobId: string): Promise<number[]> {
  const job = await prisma.lessonActivityJob.findUnique({
    select: { _count: { select: { items: true } }, endedAt: true },
    where: { id: jobId },
  });

  if (!job || job.endedAt) {
    return [];
  }

  return Array.from(
    { length: Math.min(LESSON_ACTIVITY_LANES, job._count.items) },
    (_, lane) => lane,
  );
}

/**
 * The lesson this lane drafts next: one it claimed and never finished (a retried step or a lane
 * started again), else the next queued lesson in the staff person's order. Null when none is left.
 */
export async function claimNextLessonActivity({
  jobId,
  lane,
}: {
  jobId: string;
  lane: number;
}): Promise<string | null> {
  const own = await prisma.lessonActivityJobItem.findFirst({
    select: { lessonId: true },
    where: { jobId, lane, status: "running" },
  });

  if (own) {
    return own.lessonId;
  }

  const [claimed] = await prisma.$queryRaw<{ lesson_id: string }[]>`
    UPDATE lesson_activity_job_items AS item
    SET status = 'running', lane = ${lane}
    FROM (
      SELECT lesson_id FROM lesson_activity_job_items
      WHERE job_id = ${jobId}::uuid AND status = 'queued'
      ORDER BY position
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) AS next
    WHERE item.job_id = ${jobId}::uuid AND item.lesson_id = next.lesson_id
    RETURNING item.lesson_id
  `;

  return claimed?.lesson_id ?? null;
}

export type LessonActivityState = LessonActivitiesDraftState;
export type FinishedLessonActivity = FinishedLessonActivitiesDraft;

/** Staff drafts are shared content. */
const ANALYTICS = { contentScope: "shared" } as const;

/** One stage of a lesson's draft: at most one model call. */
export function advanceLessonActivity(
  state: LessonActivitiesDraftState,
): Promise<LessonActivitiesDraftState> {
  return advanceLessonActivitiesDraft({ analytics: ANALYTICS, state });
}

/** Keeps the finished draft and records how the lesson ended in its job. */
export async function finishLessonActivity({
  jobId,
  state,
}: {
  jobId: string;
  state: FinishedLessonActivitiesDraft;
}): Promise<void> {
  const outcome = await saveLessonActivitiesDraft(state);

  await prisma.lessonActivityJobItem.update({
    data: {
      base: outcome.status === "drafted" ? state.key : null,
      costUsd: state.costUsd,
      reason: outcome.status === "skipped" ? outcome.reason : null,
      status: outcome.status,
    },
    where: { jobId_lessonId: { jobId, lessonId: state.lessonId } },
  });
}

/** A lesson whose drafting kept failing: rerunning the command with its id drafts it again. */
export async function failLessonActivity({
  jobId,
  lessonId,
}: {
  jobId: string;
  lessonId: string;
}): Promise<void> {
  await prisma.lessonActivityJobItem.update({
    data: { reason: "Planning, writing or checking failed. Retry this lesson.", status: "failed" },
    where: { jobId_lessonId: { jobId, lessonId } },
  });
}

/**
 * Ends the job once no lesson is queued or running. A lane that stopped mid-lesson keeps its job
 * open, so the next start of the same command runs that lane again.
 */
export async function endLessonActivitiesJob(jobId: string): Promise<void> {
  await prisma.lessonActivityJob.updateMany({
    data: { endedAt: new Date() },
    where: { endedAt: null, id: jobId, items: { none: { status: { in: ["queued", "running"] } } } },
  });
}
