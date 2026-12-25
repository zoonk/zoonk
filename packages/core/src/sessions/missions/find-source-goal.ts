import "server-only";
import { type Goal, db } from "@zoonk/db";
import { type MissionCompletionSource } from "./settle-missions";

/** The goal the activity was for, from what the server saved about it. */
export async function findSourceGoal({
  source,
  userId,
}: {
  source: MissionCompletionSource;
  userId: string;
}): Promise<Goal | null> {
  const { id, kind } = source;

  if (kind === "conversation") {
    const call = await db.query.languageConversations.findFirst({
      columns: {},
      where: { id, userId },
      with: { goal: true },
    });

    return call?.goal ?? null;
  }

  if (kind === "buddyQuestion") {
    const question = await db.query.tutorQuestionActivities.findFirst({
      columns: { goalId: true },
      where: { questionId: id, userId },
    });

    return findGoal({ goalId: question?.goalId, userId });
  }

  if (kind === "mistakePractice") {
    const run = await db.query.learningEvents.findFirst({
      columns: { goalId: true },
      where: { id, userId },
    });

    return findGoal({ goalId: run?.goalId, userId });
  }

  if (kind === "pronunciationRound") {
    const round = await db.query.learningEvents.findFirst({
      columns: { goalId: true },
      orderBy: { id: "desc" },
      where: { lessonKind: "pronunciationReview", userId },
    });

    return findGoal({ goalId: round?.goalId, userId });
  }

  return null;
}

async function findGoal({
  goalId,
  userId,
}: {
  goalId: string | null | undefined;
  userId: string;
}): Promise<Goal | null> {
  if (!goalId) {
    return null;
  }

  const goal = await db.query.goals.findFirst({ where: { id: goalId, userId } });
  return goal ?? null;
}
