import "server-only";
import { type LearningEvent, prisma } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { lockOpenRun } from "./lesson-runs";

/**
 * An answer no listed answer matches that no model could check this time (the screen's grades
 * for the day ran out) is saved nowhere, so its sitting remembers the screen: the learner moved on
 * with a sample answer shown, and completion doesn't ask for that screen again.
 */
export async function excuseUncheckedAnswer({
  runId,
  stepId,
  userId,
}: {
  runId: string;
  stepId: string;
  userId: string;
}) {
  // Reopening the lesson under another study session rewrites the run's ids under the learner's
  // lock, so this write takes it too instead of racing that rewrite.
  await prisma.$transaction(async (tx) => {
    await lockLearner(tx, { userId });

    if (!(await lockOpenRun(tx, runId))) {
      return;
    }

    const { contentIds } = await tx.learningEvent.findUniqueOrThrow({
      select: { contentIds: true },
      where: { id: runId },
    });

    const content = isJsonObject(contentIds) ? contentIds : {};
    const excused = readStringArray(content.uncheckedStepIds);

    if (excused.includes(stepId)) {
      return;
    }

    await tx.learningEvent.update({
      data: { contentIds: { ...content, uncheckedStepIds: [...excused, stepId] } },
      where: { id: runId },
    });
  });
}

export function readUncheckedStepIds(sittings: readonly Pick<LearningEvent, "contentIds">[]) {
  return [
    ...new Set(
      sittings.flatMap(({ contentIds }) =>
        isJsonObject(contentIds) ? readStringArray(contentIds.uncheckedStepIds) : [],
      ),
    ),
  ];
}

/** Turns moved past unchecked that hold no answer of the learner's: resuming skips them, as completion does. */
export function readExcusedStepIds({
  answers,
  uncheckedStepIds,
}: {
  answers: readonly { stepId: string }[];
  uncheckedStepIds: readonly string[];
}) {
  const answered = new Set(answers.map((answer) => answer.stepId));
  return uncheckedStepIds.filter((stepId) => !answered.has(stepId));
}
