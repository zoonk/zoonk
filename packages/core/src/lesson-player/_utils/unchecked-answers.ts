import "server-only";
import { type LearningEvent, prisma } from "@zoonk/db";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";

/**
 * A reply no listed answer matches that no model could check this time is saved nowhere, so its
 * sitting remembers the screen: the learner moved on with the right reply shown, and completion
 * doesn't ask for that screen again.
 */
export async function excuseUncheckedAnswer({ runId, stepId }: { runId: string; stepId: string }) {
  await prisma.$transaction(async (tx) => {
    const open = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "learning_events"
      WHERE "id" = ${runId}::uuid AND "ended_at" IS NULL
      FOR UPDATE
    `;

    if (open.length === 0) {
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
