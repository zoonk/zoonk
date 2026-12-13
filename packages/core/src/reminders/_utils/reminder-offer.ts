import "server-only";
import { prisma } from "@zoonk/db";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { io } from "next/cache";
import { getRequestPlatform } from "../../analytics/request-platform";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { getLocalDaysBetween } from "../../learner/_utils/local-time";
import { type StoryBeat } from "../../sessions/completion-story-contract";
import { roundToQuarterHour } from "./quarter-hour";
import { getReminderPhone } from "./reminder-phone";

export function canOfferReminder({
  now,
  reminder,
}: Parameters<typeof getReminderPhone>[0]): boolean {
  return !(
    reminder?.offeredAt ||
    reminder?.emailOn ||
    (reminder?.pushOn && getReminderPhone({ now, reminder }))
  );
}

type ReminderAsk = Extract<StoryBeat, { kind: "week" }>["reminder"];

const WALL_CLOCK = { end: "YYYY-MM-DDTHH:mm".length, start: "YYYY-MM-DDT".length };

function getWallClock({ date, timeZone }: { date: Date; timeZone: string }): string {
  const local = new Date(date.getTime() + getTimeZoneOffsetMs({ date, timeZone }));
  return local.toISOString().slice(WALL_CLOCK.start, WALL_CLOCK.end);
}

/**
 * The reminder a lesson finished today asks about: once per learner, and never with a channel on.
 * A story opened on a later day doesn't ask, since its time is the one the lesson was finished at.
 */
export async function findReminderAsk({
  finishedAt,
  userId,
}: {
  finishedAt: Date;
  userId: string;
}): Promise<ReminderAsk> {
  await io();
  const now = new Date();

  const [reminder, timeZone, platform] = await Promise.all([
    prisma.studyReminder.findUnique({
      include: { pushSession: { select: { expiresAt: true } } },
      where: { userId },
    }),
    getLearnerTimeZone({ userId }),
    getRequestPlatform(),
  ]);

  if (
    !canOfferReminder({ now, reminder }) ||
    getLocalDaysBetween({ from: finishedAt, timeZone, to: now }) !== 0
  ) {
    return null;
  }

  return {
    channel: platform === "ios" || platform === "android" ? "push" : "email",
    time: roundToQuarterHour(getWallClock({ date: finishedAt, timeZone })),
    timeZone,
  };
}
