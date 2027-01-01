import "server-only";
import { getContributionCalendarDateRangeFromEndDate } from "@zoonk/utils/contribution-calendar";
import { readLifetimeDailyProgress } from "./_utils/daily-progress-rows";
import { getProgressSession } from "./_utils/progress-cache";
import { type EnergyData, projectPersistedEnergy } from "./energy";
import { buildEnergyData } from "./energy-queries";
import { getRequestProgressDateContext } from "./get-request-date-context";
import { getUserProgress } from "./get-user-progress";
import { hasUserLearningProgress } from "./user-progress";

/** Returns a 53-week visible timeline plus lifetime insights; null without a session. */
export async function getEnergyData(): Promise<EnergyData | null> {
  "use cache: private";

  const [session, dateContext] = await Promise.all([
    getProgressSession(),
    getRequestProgressDateContext(),
  ]);

  if (!session) {
    return null;
  }

  const dateRange = getContributionCalendarDateRangeFromEndDate(dateContext.currentDate);

  const [progress, rows] = await Promise.all([
    getUserProgress(),
    readLifetimeDailyProgress(session.user.id),
  ]);

  const projection = hasUserLearningProgress(progress)
    ? projectPersistedEnergy({
        persistedEnergy: progress,
        targetDate: dateContext.currentDate,
        timeZone: dateContext.timeZone,
      })
    : null;

  return buildEnergyData({ ...dateRange, currentEnergy: projection?.currentEnergy ?? null, rows });
}
