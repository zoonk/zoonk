import "server-only";
import { type Goal, db, tables } from "@zoonk/db";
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

  const saved = await db.query.studySessions.findFirst({
    where: { ...day, localDate: { eq: day.localDate } },
  });

  const next = saved ? null : await loadGoalNext({ goal, now });

  if (!next) {
    return;
  }

  const missions = await loadMissionDocument({ goal, next, now });

  await writeLearnerChange({ userId }, async (tx) => {
    const count =
      (
        await tx
          .insert(tables.studySessions)
          .values([{ ...day, missions }])
          .onConflictDoNothing()
      ).rowCount ?? 0;

    return count > 0 ? null : unchanged(null);
  });
}
