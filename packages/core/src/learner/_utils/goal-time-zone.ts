import "server-only";
import { type Goal, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getAnswerTimeZone } from "./owned-goal";

type StudyGoal = Pick<Goal, "id" | "timezone" | "userId">;

async function hasStudiedOn({
  client = db,
  day,
  goalId,
  userId,
}: {
  client?: TransactionClient;
  day: Date;
  goalId: string;
  userId: string;
}): Promise<boolean> {
  const answer = await client.query.attempts.findFirst({
    columns: { id: true },
    where: { localDate: { eq: day }, userId },
  });

  if (answer) {
    return true;
  }

  const finished = await client.query.dailyProgress.findFirst({
    columns: { lessonsCompleted: true },
    where: { date: { eq: day }, userId },
  });

  if (finished?.lessonsCompleted) {
    return true;
  }

  const block = await client.query.studySessionBlocks.findFirst({
    columns: { id: true },
    where: { session: { goalId, localDate: { eq: day }, userId }, startedAt: { isNotNull: true } },
  });

  if (block) {
    return true;
  }

  const lesson = await client.query.learningEvents.findFirst({
    columns: { id: true },
    where: {
      endedAt: { isNull: true },
      goalId,
      kind: "lesson",
      lessonKind: "library",
      localDate: { eq: day },
      userId,
    },
  });

  return Boolean(lesson);
}

/** A device can move the goal until the learner starts work in its saved day. */
export async function studyGoalAt<T extends StudyGoal>({
  client,
  goal,
  now,
  timeZone,
}: {
  client?: TransactionClient;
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
    ? await tx.query.goals.findFirst({
        columns: { id: true, timezone: true, userId: true },
        where: { id, status: "active", userId },
      })
    : null;

  if (!saved) {
    return getAnswerTimeZone({ goal: null, timeZone });
  }

  const goal = await studyGoalAt({ client: tx, goal: saved, now, timeZone });

  if (goal.timezone !== saved.timezone) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ timezone: goal.timezone })
        .where(eq(tables.goals.id, goal.id))
        .returning({ id: tables.goals.id }),
    );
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
    ? await db.query.goals.findFirst({
        columns: { id: true, timezone: true, userId: true },
        where: { id: goalId },
      })
    : null;

  return getStudyTimeZone({ goal: goal ?? null, timeZone });
}
