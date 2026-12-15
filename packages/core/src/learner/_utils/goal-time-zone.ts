import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getAnswerTimeZone } from "./owned-goal";

type StudyGoal = Pick<Goal, "id" | "timezone" | "userId">;

type StudyReader = Pick<
  TransactionClient,
  "attempt" | "studySessionBlock" | "dailyProgress" | "learningEvent"
>;

async function hasStudiedOn({
  client = prisma,
  day,
  goalId,
  userId,
}: {
  client?: StudyReader;
  day: Date;
  goalId: string;
  userId: string;
}): Promise<boolean> {
  const answer = await client.attempt.findFirst({
    select: { id: true },
    where: { localDate: day, userId },
  });

  if (answer) {
    return true;
  }

  const finished = await client.dailyProgress.findUnique({
    select: { lessonsCompleted: true },
    where: { userDate: { date: day, userId } },
  });

  if (finished?.lessonsCompleted) {
    return true;
  }

  const block = await client.studySessionBlock.findFirst({
    select: { id: true },
    where: { session: { goalId, localDate: day, userId }, startedAt: { not: null } },
  });

  if (block) {
    return true;
  }

  const lesson = await client.learningEvent.findFirst({
    select: { id: true },
    where: { endedAt: null, goalId, kind: "lesson", lessonKind: "library", localDate: day, userId },
  });

  return lesson !== null;
}

/** A device can move the goal until the learner starts work in its saved day. */
export async function studyGoalAt<T extends StudyGoal>({
  client,
  goal,
  now,
  timeZone,
}: {
  client?: StudyReader;
  goal: T;
  now: Date;
  timeZone?: string | null;
}): Promise<T> {
  if (!timeZone || timeZone === goal.timezone || !isValidTimeZone(timeZone)) {
    return goal;
  }

  if (goal.timezone && isValidTimeZone(goal.timezone)) {
    const day = getDateInTimeZone({ date: now, timeZone: goal.timezone });

    if (await hasStudiedOn({ client, day, goalId: goal.id, userId: goal.userId })) {
      return goal;
    }
  }

  return { ...goal, timezone: timeZone };
}

/** Under the learner lock, before the first answer can count as study in the old zone. */
export async function adoptStudyZone(
  tx: TransactionClient,
  {
    goalId,
    now,
    timeZone,
    userId,
  }: { goalId?: string | null; now: Date; timeZone?: string; userId: string },
): Promise<string> {
  const id = goalId === undefined ? await findActiveGoalId(userId, undefined, tx) : goalId;

  const saved = id
    ? await tx.goal.findFirst({
        select: { id: true, timezone: true, userId: true },
        where: { id, status: "active", userId },
      })
    : null;

  if (!saved) {
    return getAnswerTimeZone({ goal: null, timeZone });
  }

  const goal = await studyGoalAt({ client: tx, goal: saved, now, timeZone });

  if (goal.timezone !== saved.timezone) {
    await tx.goal.update({ data: { timezone: goal.timezone }, where: { id: goal.id } });
  }

  return getAnswerTimeZone({ goal, timeZone });
}

export async function getStudyTimeZone({
  goal,
  now = new Date(),
  timeZone,
}: {
  goal: StudyGoal | null;
  now?: Date;
  timeZone?: string | null;
}): Promise<string> {
  const preview = goal && (await studyGoalAt({ goal, now, timeZone }));
  return getAnswerTimeZone({ goal: preview, timeZone });
}

export async function getLearnerTimeZone({
  timeZone,
  userId,
}: {
  timeZone?: string | null;
  userId: string;
}): Promise<string> {
  const goalId = await findActiveGoalId(userId);

  const goal = goalId
    ? await prisma.goal.findUnique({
        select: { id: true, timezone: true, userId: true },
        where: { id: goalId },
      })
    : null;

  return getStudyTimeZone({ goal, timeZone });
}
