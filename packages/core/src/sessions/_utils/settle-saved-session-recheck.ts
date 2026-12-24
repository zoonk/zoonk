import { type Attempt, and, jsonAt, prisma } from "@zoonk/db";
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

  const recorded = await prisma.orm.public.PlanChange.where((row, tools) =>
    and(
      row.createdAt.gte(answeredAt),
      row.kind.eq("relearn"),
      jsonAt(tools, row.payload, ["recheckedSkillIds"]).contains([skillId]),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
    ),
  )
    .select("id")
    .first();

  if (recorded) {
    return;
  }

  await restorePathLessons({ goalId, now: new Date(), skillIds: [skillId] });
}
