import { type LearningEvent, db } from "@zoonk/db";
import { findCompletionLesson, findSittingVersion } from "./lesson-rows";
import { loadProgressRuns } from "./lesson-runs";
import { practiceAnswers } from "./practice-answers";
import { readPlaces } from "./saved-place";
import { readUncheckedStepIds } from "./unchecked-answers";

/** Skipped writing, unchecked answers, screens the app couldn't show and the learner's place identify the opened version when no recorded answer does. */
export async function loadPlayedLesson({
  lessonId,
  organizationId,
  run,
  skippedWritingStepIds: inputSkippedWritingStepIds,
  unplayableStepIds = [],
  userId,
}: {
  lessonId: string;
  organizationId?: string;
  run: LearningEvent;
  skippedWritingStepIds?: string[];
  unplayableStepIds?: string[];
  userId: string;
}) {
  const skippedWritingStepIds = [...new Set(inputSkippedWritingStepIds)];

  const progress = await loadProgressRuns({
    lessonId,
    organizationId,
    until: run.startedAt,
    userId,
  });

  const sittings = progress.length > 0 ? progress : [run];
  const uncheckedStepIds = readUncheckedStepIds(sittings);

  // An earlier sitting's excuse may name a version a fix has since replaced.
  const excusedStepIds = [
    ...skippedWritingStepIds,
    ...readUncheckedStepIds([run]),
    ...unplayableStepIds,
  ];

  const version = await findSittingVersion({
    completions: practiceAnswers(sittings),
    excusedStepIds,
    lessonId,
    places: readPlaces(sittings),
    since: sittings[0]?.startedAt ?? run.startedAt,
    userId,
  });

  // An excused first answer leaves no attempt to identify the version the learner opened.
  const retired =
    version === null &&
    (await db.query.steps.findFirst({
      columns: { version: true },
      orderBy: { retiredAt: "asc" },
      where: {
        createdAt: { lte: run.startedAt },
        lessonId,
        retiredAt: { gte: run.startedAt },
        staged: false,
      },
    }));

  const lesson = await findCompletionLesson({
    lessonId,
    userId,
    version: version ?? (retired ? retired.version : null),
  });

  return { lesson, sittings, skippedWritingStepIds, uncheckedStepIds };
}
