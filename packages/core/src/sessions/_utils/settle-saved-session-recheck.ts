import { type Attempt, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { restorePathLessons } from "../../learner/_utils/restore-path-lessons";
import { type StudySessionRow } from "./study-session-access";

export async function settleSavedSessionRecheck({
  attempt,
  session,
}: {
  attempt: Attempt;
  session: StudySessionRow;
}): Promise<void> {
  const { answer, answeredAt, isCorrect, skillId } = attempt;
  const { goalId } = session;

  if (isCorrect || !goalId || !skillId || !isJsonObject(answer)) {
    return;
  }

  const recheck = answer.placementRecheck === true;

  if (!recheck && answer.passedOverMiss !== true) {
    return;
  }

  const recorded = await prisma.planChange.findFirst({
    select: { id: true },
    where: {
      createdAt: { gte: answeredAt },
      kind: "relearn",
      payload: { array_contains: [skillId], path: ["recheckedSkillIds"] },
      plan: { goalId },
    },
  });

  if (recorded) {
    return;
  }

  await restorePathLessons({ goalId, now: new Date(), skillIds: [skillId] });
}
