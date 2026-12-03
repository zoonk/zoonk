import "server-only";
import { prisma } from "@zoonk/db";
import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraftState,
  advanceLessonActivitiesDraft,
  saveLessonActivitiesDraft,
} from "../library/lessons/add-lesson-activities";
import { LESSON_ACTIVITIES } from "./_utils/lesson-activity-job";
import { listStaffJobLanes } from "./_utils/staff-job";
import { LESSON_ACTIVITY_LANES } from "./lesson-activities";

export function listLessonActivityLanes(jobId: string): Promise<number[]> {
  return listStaffJobLanes({ jobId, kind: LESSON_ACTIVITIES, maxLanes: LESSON_ACTIVITY_LANES });
}

export {
  claimNextStaffJobItem as claimNextLessonActivity,
  endStaffJob as endLessonActivitiesJob,
} from "./_utils/staff-job";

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

  await prisma.staffJobItem.update({
    data: {
      costUsd: state.costUsd,
      reason: outcome.status === "skipped" ? outcome.reason : null,
      source: outcome.findings === undefined ? null : state.key,
      status: outcome.status,
    },
    where: { jobId_targetId: { jobId, targetId: state.lessonId } },
  });
}

/** A lesson whose drafting kept failing: rerunning the command with its id drafts it again. */
export async function failLessonActivity({
  costUsd,
  jobId,
  lessonId,
}: {
  costUsd: number;
  jobId: string;
  lessonId: string;
}): Promise<void> {
  await prisma.staffJobItem.update({
    data: {
      costUsd,
      reason: "Planning, writing or checking failed. Retry this lesson.",
      status: "failed",
    },
    where: { jobId_targetId: { jobId, targetId: lessonId } },
  });
}
