import "server-only";
import { type LearningEvent, db, eq, foundRow, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { getActivityTemplate } from "../../library/activities/activity-templates";
import { type PlayableLibraryStep } from "../playable-lesson";
import { lockOpenRun } from "./lesson-runs";

/**
 * An answer no listed answer matches that no model could check this time (the screen's grades
 * for the day ran out) is saved nowhere, so its sitting remembers the screen: the learner moved on
 * with a sample answer shown, and completion doesn't ask for that screen again.
 */
export async function excuseUncheckedAnswer({
  deferred = false,
  runId,
  stepId,
  userId,
}: {
  deferred?: boolean;
  runId: string;
  stepId: string;
  userId: string;
}) {
  // Reopening the lesson under another study session rewrites the run's ids under the learner's
  // lock, so this write takes it too instead of racing that rewrite.
  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    if (!(await lockOpenRun(tx, runId))) {
      return;
    }

    const { contentIds } = foundRow(
      await tx.query.learningEvents.findFirst({
        columns: { contentIds: true },
        where: { id: runId },
      }),
    );

    const content = isJsonObject(contentIds) ? contentIds : {};
    const key = deferred ? "deferredStepIds" : "uncheckedStepIds";
    const excused = readStringArray(content[key]);

    if (excused.includes(stepId)) {
      return;
    }

    foundRow(
      await tx
        .update(tables.learningEvents)
        .set({ contentIds: { ...content, [key]: [...excused, stepId] } })
        .where(eq(tables.learningEvents.id, runId))
        .returning({ id: tables.learningEvents.id }),
    );
  });

  if (deferred) {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }
}

export function readDeferredStepIds(sittings: readonly Pick<LearningEvent, "contentIds">[]) {
  return [
    ...new Set(
      sittings.flatMap(({ contentIds }) =>
        isJsonObject(contentIds) ? readStringArray(contentIds.deferredStepIds) : [],
      ),
    ),
  ];
}

export function readUncheckedStepIds(sittings: readonly Pick<LearningEvent, "contentIds">[]) {
  return [
    ...readDeferredStepIds(sittings),
    ...new Set(
      sittings.flatMap(({ contentIds }) =>
        isJsonObject(contentIds) ? readStringArray(contentIds.uncheckedStepIds) : [],
      ),
    ),
  ];
}

/**
 * Turns the learner moved past unchecked that hold no right answer: resuming skips them, as
 * completion does. A miss before the unchecked try stays in the score, but the turn isn't offered
 * again.
 */
export function readExcusedStepIds({
  answers,
  uncheckedStepIds,
}: {
  answers: readonly { isCorrect: boolean; stepId: string }[];
  uncheckedStepIds: readonly string[];
}) {
  const right = new Set(
    answers.filter((answer) => answer.isCorrect).map((answer) => answer.stepId),
  );

  return uncheckedStepIds.filter((stepId) => !right.has(stepId));
}

export function isDeferrablePractice(step: PlayableLibraryStep) {
  return (
    step.kind === "activity" &&
    Boolean(step.content.practice) &&
    step.content.check.kind === "explore" &&
    getActivityTemplate(step.content.template)?.deferrable
  );
}
