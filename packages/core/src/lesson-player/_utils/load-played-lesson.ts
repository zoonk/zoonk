import { type LearningEvent } from "@zoonk/db";
import { findCompletionLesson } from "./lesson-rows";
import { loadProgressRuns } from "./lesson-runs";
import { findProgressVersion } from "./progress-version";
import { readUncheckedStepIds } from "./unchecked-answers";

/** Skipped writing, unchecked answers and screens the app couldn't show identify the opened version when no recorded answer does. */
export async function loadPlayedLesson({
  lessonId,
  run,
  skippedWritingStepIds: inputSkippedWritingStepIds,
  unplayableStepIds = [],
  userId,
}: {
  lessonId: string;
  run: LearningEvent;
  skippedWritingStepIds?: string[];
  unplayableStepIds?: string[];
  userId: string;
}) {
  const skippedWritingStepIds = [...new Set(inputSkippedWritingStepIds)];
  const progress = await loadProgressRuns({ lessonId, until: run.startedAt, userId });
  const sittings = progress.length > 0 ? progress : [run];
  const uncheckedStepIds = readUncheckedStepIds(sittings);

  const version = await findProgressVersion({
    extraStepIds: [...skippedWritingStepIds, ...readUncheckedStepIds([run]), ...unplayableStepIds],
    lessonId,
    runs: sittings,
    userId,
  });

  const lesson = await findCompletionLesson({ lessonId, userId, version });

  return { lesson, sittings, skippedWritingStepIds, uncheckedStepIds };
}
