import {
  type LessonActivitiesDraft,
  type LessonActivitiesDraftState,
  advanceLessonActivitiesDraft,
  saveLessonActivitiesDraft,
} from "../add-lesson-activities";

/** Drafts a lesson as a job's lane does, one stage at a time, and keeps the draft. */
export async function draftLessonActivities({
  lessonId,
}: {
  lessonId: string;
}): Promise<LessonActivitiesDraft> {
  let state: LessonActivitiesDraftState = { costUsd: 0, lessonId, stage: "start" };

  while (state.stage !== "done") {
    // oxlint-disable-next-line no-await-in-loop -- Each stage needs the one before it.
    state = await advanceLessonActivitiesDraft({ state });
  }

  return saveLessonActivitiesDraft(state);
}
