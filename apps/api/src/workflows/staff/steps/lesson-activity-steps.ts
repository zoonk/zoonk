import {
  type FinishedLessonActivity,
  type LessonActivityState,
  advanceLessonActivity,
  claimNextLessonActivity,
  endLessonActivitiesJob,
  failLessonActivity,
  finishLessonActivity,
} from "@zoonk/core/staff/lesson-activity-runs";

export async function claimNextLessonStep(input: {
  jobId: string;
  lane: number;
}): Promise<string | null> {
  "use step";

  return claimNextLessonActivity(input);
}

export async function advanceLessonStep(state: LessonActivityState): Promise<LessonActivityState> {
  "use step";

  return advanceLessonActivity(state);
}

export async function finishLessonStep(input: {
  jobId: string;
  state: FinishedLessonActivity;
}): Promise<void> {
  "use step";

  await finishLessonActivity(input);
}

export async function failLessonStep(input: {
  costUsd: number;
  jobId: string;
  lessonId: string;
}): Promise<void> {
  "use step";

  await failLessonActivity(input);
}

export async function endJobStep(jobId: string): Promise<void> {
  "use step";

  await endLessonActivitiesJob(jobId);
}
