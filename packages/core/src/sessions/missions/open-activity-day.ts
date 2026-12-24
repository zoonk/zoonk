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
    const call = await prisma.orm.public.LanguageConversation.where({ id, userId })
      .select("id")
      .include("goal")
      .first();

    return call?.goal ?? null;
  }

  if (kind === "buddyQuestion") {
    const question = await prisma.orm.public.TutorQuestionActivity.where({ questionId: id, userId })
      .select("goalId")
      .first();

    return findGoal({ goalId: question?.goalId, userId });
  }

  if (kind === "mistakePractice") {
    const run = await prisma.orm.public.LearningEvent.where({ id, userId })
      .select("goalId")
      .first();

    return findGoal({ goalId: run?.goalId, userId });
  }

  if (kind === "pronunciationRound") {
    const round = await prisma.orm.public.LearningEvent.where({
      lessonKind: "pronunciationReview",
      userId,
    })
      .orderBy((row) => row.id.desc())
      .select("goalId")
      .first();

    return findGoal({ goalId: round?.goalId, userId });
  }

  return null;
}

function findGoal({ goalId, userId }: { goalId: string | null | undefined; userId: string }) {
  return goalId ? prisma.orm.public.Goal.where({ id: goalId, userId }).first() : null;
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
  const saved = await prisma.orm.public.StudySession.where(day).first();
  const next = saved ? null : await loadGoalNext({ goal, now });

  if (!next) {
    return;
  }

  const missions = await loadMissionDocument({ goal, next, now });

  await writeLearnerChange({ userId }, async (tx) => {
    const count = await tx.orm.public.StudySession.createAndCount([{ ...day, missions }], {
      onConflict: "skip",
    });

    return count > 0 ? null : unchanged(null);
  });
}
