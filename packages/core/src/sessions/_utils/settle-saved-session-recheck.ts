import { type Attempt, db, jsonAt } from "@zoonk/db";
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

  if (isCorrect || !goalId || !skillId || !isJsonObject(answer) || answer.passedOverMiss !== true) {
    return;
  }

  const recorded = await db.query.planChanges.findFirst({
    columns: { id: true },
    where: {
      RAW: (row) => jsonAt(row.payload, ["recheckedSkillIds"]).contains([skillId]),
      createdAt: { gte: answeredAt },
      kind: "relearn",
      plan: { goalId },
    },
  });

  if (recorded) {
    return;
  }

  await restorePathLessons({ goalId, now: new Date(), skillIds: [skillId] });
}
