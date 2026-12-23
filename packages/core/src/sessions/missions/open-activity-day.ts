import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { studyGoalAt } from "../../learner/_utils/goal-time-zone";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { loadMissionDocument } from "./goal-missions";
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

/** An activity outside the path can be the goal's first of the day, before any stop saved its missions. */
export async function openActivityDay({
  now,
  timeZone,
  source,
  userId,
}: {
  now: Date;
  timeZone: string;
  source: MissionCompletionSource;
  userId: string;
}): Promise<void> {
  const current = await findSourceGoal({ source, userId });
  const goal = current && (await studyGoalAt({ goal: current, now, timeZone }));

  if (!goal) {
    return;
  }

  const day = { goalId: goal.id, localDate: getActivityDay({ finishedAt: now, goal }), userId };
  const saved = await prisma.studySession.findUnique({ where: { userGoalDate: day } });
  const next = saved ? null : await loadGoalNext({ goal, now });

  if (!next) {
    return;
  }

  const missions = await loadMissionDocument({ goal, next, now });

  await writeLearnerChange({ userId }, async (tx) => {
    const { count } = await tx.studySession.createMany({
      data: [{ ...day, missions }],
      skipDuplicates: true,
    });

    return count > 0 ? null : unchanged(null);
  });
}
