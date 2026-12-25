import "server-only";
import { db, foundRow, matching, tables } from "@zoonk/db";
import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraftState,
  advanceLessonActivitiesDraft,
  saveLessonActivitiesDraft,
} from "../library/lessons/add-lesson-activities";
import { listStaffJobLanes } from "./_utils/staff-job";
import { LESSON_ACTIVITY_LANES } from "./lesson-activities";

export function listLessonActivityLanes(jobId: string): Promise<number[]> {
  return listStaffJobLanes({ jobId, maxLanes: LESSON_ACTIVITY_LANES });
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

  foundRow(
    await db
      .update(tables.staffJobItems)
      .set({
        costUsd: state.costUsd,
        reason: outcome.status === "skipped" ? outcome.reason : null,
        source: outcome.findings === undefined ? null : state.key,
        status: outcome.status,
      })
      .where(matching.staffJobItems({ jobId, targetId: state.lessonId }))
      .returning({ jobId: tables.staffJobItems.jobId }),
  );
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
  foundRow(
    await db
      .update(tables.staffJobItems)
      .set({
        costUsd,
        reason: "Planning, writing or checking failed. Retry this lesson.",
        status: "failed",
      })
      .where(matching.staffJobItems({ jobId, targetId: lessonId }))
      .returning({ jobId: tables.staffJobItems.jobId }),
  );
}
