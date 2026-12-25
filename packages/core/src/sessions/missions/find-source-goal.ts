import "server-only";
import { type Goal, prisma } from "@zoonk/db";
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
    const call = await prisma.languageConversation.findFirst({
      select: { goal: true },
      where: { id, userId },
    });

    return call?.goal ?? null;
  }

  if (kind === "buddyQuestion") {
    const question = await prisma.tutorQuestionActivity.findUnique({
      select: { goalId: true },
      where: { questionId: id, userId },
    });

    return findGoal({ goalId: question?.goalId, userId });
  }

  if (kind === "mistakePractice") {
    const run = await prisma.learningEvent.findFirst({
      select: { goalId: true },
      where: { id, userId },
    });

    return findGoal({ goalId: run?.goalId, userId });
  }

  if (kind === "pronunciationRound") {
    const round = await prisma.learningEvent.findFirst({
      orderBy: { id: "desc" },
      select: { goalId: true },
      where: { lessonKind: "pronunciationReview", userId },
    });

    return findGoal({ goalId: round?.goalId, userId });
  }

  return null;
}

function findGoal({ goalId, userId }: { goalId: string | null | undefined; userId: string }) {
  return goalId ? prisma.goal.findFirst({ where: { id: goalId, userId } }) : null;
}
