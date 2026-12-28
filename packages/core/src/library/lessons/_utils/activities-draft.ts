import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraft,
  type LessonDraftKind,
} from "../add-lesson-activities";

/** `stepId` is the published screen a problem names, or null for the whole lesson. */
export type ActivityFinding = { problem: string; stepId: string | null };

export function done({
  costUsd,
  key,
  kind,
  lessonId,
  outcome,
}: {
  costUsd: number;
  key: string | null;
  kind?: LessonDraftKind;
  lessonId: string;
  outcome: LessonActivitiesDraft;
}): FinishedLessonActivitiesDraft {
  return { costUsd, key, ...(kind && { kind }), lessonId, outcome, stage: "done" };
}

export function skipped(lessonId: string, reason: string): LessonActivitiesDraft {
  return { lessonId, reason, status: "skipped" };
}
