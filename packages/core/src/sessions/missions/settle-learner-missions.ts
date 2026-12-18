import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { settleLearnerOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { openActivityDay } from "./open-activity-day";
import { type MissionCompletionSource, settleMissions } from "./settle-missions";

/** Internal: a committed learner activity can finish its goal's offered missions and onboarding steps, without ending its session. */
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

  if (source) {
    await openActivityDay({ now, source, timeZone, userId });
  }

  const day = getActivityDay({ finishedAt: now, goal: null, timeZone });
  // Goal time zones may differ from the device. Load nearby date labels, then use each goal's clock.
  const sessions = await prisma.studySession.findMany({
    select: {
      goal: { select: { id: true, timezone: true, userId: true } },
      id: true,
      localDate: true,
    },
    where: {
      localDate: {
        gte: new Date(day.getTime() - MS_PER_DAY),
        lte: new Date(day.getTime() + MS_PER_DAY),
      },
      userId,
    },
  });

  await Promise.all(
    sessions.map(async ({ goal, id, localDate }) => {
      const zone = await getStudyTimeZone({ goal, now, timeZone });
      const today = getActivityDay({ finishedAt: now, goal: null, timeZone: zone });

      if (today.getTime() === localDate.getTime()) {
        await settleMissions({ sessionId: id, source, timeZone: zone, userId });
      }
    }),
  );

  await settleLearnerOnboardingMissions({ userId });
}
