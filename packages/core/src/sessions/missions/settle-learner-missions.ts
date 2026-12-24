import "server-only";
import { and, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { findSourceGoal, openActivityDay } from "./open-activity-day";
import { type MissionCompletionSource, settleMissions } from "./settle-missions";

/** Internal: a committed learner activity can finish its goal's offered missions, without ending its session. */
export async function settleLearnerMissions({
  userId,
  timeZone,
  source,
}: {
  userId: string;
  timeZone: string;
  source?: MissionCompletionSource;
}): Promise<void> {
  const now = new Date();

  // An activity completes a mission only where it was done: in a company's goals or in Zoonk's own.
  const done = source ? await findSourceGoal({ source, userId }) : null;

  if (source) {
    await openActivityDay({ now, source, timeZone, userId });
  }

  const day = getActivityDay({ finishedAt: now, goal: null, timeZone });
  // Goal time zones may differ from the device. Load nearby date labels, then use each goal's clock.
  const sessions = await prisma.orm.public.StudySession.where({ userId })
    .where((session) =>
      and(
        session.localDate.gte(new Date(day.getTime() - MS_PER_DAY)),
        session.localDate.lte(new Date(day.getTime() + MS_PER_DAY)),
      ),
    )
    .with(
      (rows) =>
        done && rows.where((session) => session.goal.some({ organizationId: done.organizationId })),
    )
    .select("id", "localDate")
    .include("goal", (goal) => goal.select("id", "timezone", "userId"))
    .all();

  await Promise.all(
    sessions.map(async ({ goal, id, localDate }) => {
      const zone = await getStudyTimeZone({ goal, now, timeZone });
      const today = getActivityDay({ finishedAt: now, goal: null, timeZone: zone });

      if (today.getTime() === localDate.getTime()) {
        await settleMissions({ sessionId: id, source, timeZone: zone, userId });
      }
    }),
  );
}
