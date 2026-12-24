import "server-only";
import { type Goal, type TransactionClient, and, found, prisma } from "@zoonk/db";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getAnswerTimeZone } from "./owned-goal";

type StudyGoal = Pick<Goal, "id" | "timezone" | "userId">;

async function hasStudiedOn({
  client = prisma,
  day,
  goalId,
  userId,
}: {
  client?: TransactionClient;
  day: Date;
  goalId: string;
  userId: string;
}): Promise<boolean> {
  const answer = await client.orm.public.Attempt.where({ localDate: day, userId })
    .select("id")
    .first();

  if (answer) {
    return true;
  }

  const finished = await client.orm.public.DailyProgress.where({ date: day, userId })
    .select("lessonsCompleted")
    .first();

  if (finished?.lessonsCompleted) {
    return true;
  }

  const block = await client.orm.public.StudySessionBlock.where((row) =>
    and(
      row.session.some((entry) =>
        and(entry.goalId.eq(goalId), entry.localDate.eq(day), entry.userId.eq(userId)),
      ),
      row.startedAt.isNotNull(),
    ),
  )
    .select("id")
    .first();

  if (block) {
    return true;
  }

  const lesson = await client.orm.public.LearningEvent.where({
    endedAt: null,
    goalId,
    kind: "lesson",
    lessonKind: "library",
    localDate: day,
    userId,
  })
    .select("id")
    .first();

  return lesson !== null;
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
    ? await tx.orm.public.Goal.where({ id, status: "active", userId })
        .select("id", "timezone", "userId")
        .first()
    : null;

  if (!saved) {
    return getAnswerTimeZone({ goal: null, timeZone });
  }

  const goal = await studyGoalAt({ client: tx, goal: saved, now, timeZone });

  if (goal.timezone !== saved.timezone) {
    await found(tx.orm.public.Goal.where({ id: goal.id }).updateAll({ timezone: goal.timezone }));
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
    ? await prisma.orm.public.Goal.where({ id: goalId }).select("id", "timezone", "userId").first()
    : null;

  return getStudyTimeZone({ goal, timeZone });
}
