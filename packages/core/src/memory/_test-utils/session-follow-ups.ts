import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { claimDailyInsight, saveDailyInsight, writeDailyInsight } from "../insights/daily-insight";

/** After the fixtures' answers, which land at noon UTC today at the latest. */
function afterTodaysAnswers(): Date {
  return new Date(Math.max(Date.now(), new Date().setUTCHours(12, 0, 0, 0)) + 1000);
}

/** Runs a session end's owed insight in the follow-up workflow's order of steps. */
export async function runSessionFollowUps({
  endedAt = afterTodaysAnswers(),
  goalId,
  timeZone = "UTC",
  userId,
}: {
  endedAt?: Date;
  goalId: string;
  timeZone?: string;
  userId: string;
}): Promise<void> {
  const insight = await writeSessionInsight({ endedAt, goalId, timeZone, userId });

  if (insight) {
    await saveDailyInsight({ ...insight, userId });
  }
}

/** The day's insight claimed and written, as the steps before its save leave it. */
export async function writeSessionInsight({
  endedAt = afterTodaysAnswers(),
  goalId,
  timeZone = "UTC",
  userId,
}: {
  endedAt?: Date;
  goalId: string;
  timeZone?: string;
  userId: string;
}) {
  const end = { endedAt: endedAt.toISOString(), goalId, timeZone, userId };
  const date = getDateInTimeZone({ date: endedAt, timeZone }).toISOString().slice(0, 10);
  const claim = await claimDailyInsight({ ...end, date });

  return claim ? { claim, written: await writeDailyInsight({ ...end, claim }) } : null;
}
