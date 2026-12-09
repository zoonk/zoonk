import { type Attempt, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { bringBackMissedLessons } from "../../plans/bring-back-missed-lessons";
import { type StudySessionRow } from "./study-session-access";

export async function settleSavedSessionRecheck({
  attempt,
  session,
  timeZone: answerZone,
}: {
  attempt: Attempt;
  session: StudySessionRow;
  timeZone?: string | null;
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

  await bringBackMissedLessons({
    goalId,
    now: new Date(),
    skillIds: [skillId],
    timeZone: getAnswerTimeZone({ goal: session.goal, timeZone: answerZone }),
  });
}
