import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { openActivityDay } from "./open-activity-day";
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

  if (source) {
    await openActivityDay({ now, source, userId });
  }

  const day = getActivityDay({ finishedAt: now, goal: null, timeZone });
  // Goal time zones may differ from the device. Load nearby date labels, then use each goal's clock.
  const sessions = await prisma.studySession.findMany({
    select: { goal: { select: { timezone: true } }, id: true, localDate: true },
    where: {
      localDate: {
        gte: new Date(day.getTime() - MS_PER_DAY),
        lte: new Date(day.getTime() + MS_PER_DAY),
      },
      userId,
    },
  });

  const current = sessions.filter(
    ({ goal, localDate }) =>
      getActivityDay({ finishedAt: now, goal, timeZone }).getTime() === localDate.getTime(),
  );

  await Promise.all(
    current.map((session) =>
      settleMissions({
        sessionId: session.id,
        source,
        timeZone: session.goal?.timezone ?? timeZone,
        userId,
      }),
    ),
  );
}
