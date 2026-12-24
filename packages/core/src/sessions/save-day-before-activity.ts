import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { studyGoalAt } from "../learner/_utils/goal-time-zone";
import { type LearnerScope } from "../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { openGoalDay } from "../stops/_utils/day-record";

/** Only active owned goals qualify; language activities credit only goals learning that language. */
async function findActivityGoal({
  goalId,
  language,
  organizationId,
  userId,
}: LearnerScope & { goalId?: string; language?: string | null }): Promise<Goal | null> {
  const id = goalId ?? (await findActiveGoalId(userId, undefined, prisma, organizationId));

  const goal = id
    ? await prisma.orm.public.Goal.where({ id, status: "active", userId })
        .with((goals) => organizationId && goals.where({ organizationId }))
        .first()
    : null;

  if (language !== undefined && (goal?.kind !== "language" || goal.targetLanguage !== language)) {
    return null;
  }

  return goal;
}

/** Internal POST-only; save the shown day's missions before recording off-session activity, logging failures without blocking it. */
export async function saveDayBeforeActivity({
  goalId,
  language,
  now = new Date(),
  organizationId,
  timeZone,
  userId,
}: LearnerScope & {
  /** The goal the request says the activity is for; without one, the goal Today shows. */
  goalId?: string;
  /** The language a drill, a round or a call is in; null for one in no goal's language. */
  language?: string | null;
  now?: Date;
  timeZone?: string;
}): Promise<void> {
  const { error } = await safeAsync(async () => {
    const saved = await findActivityGoal({ goalId, language, organizationId, userId });

    if (!saved) {
      return;
    }

    const goal = await studyGoalAt({ goal: saved, now, timeZone });
    const zone = getAnswerTimeZone({ goal, timeZone });

    const localDate = getDateInTimeZone({ date: now, timeZone: zone });
    await openGoalDay({ goal, localDate, now });
  });

  if (error) {
    reportFailure("Could not save the day before an activity", { error });
  }
}
