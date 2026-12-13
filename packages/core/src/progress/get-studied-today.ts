import "server-only";
import { readDayProgress } from "../learner/facts/day-progress";
import { toIsoDate } from "../plans/path/plan-date";
import { getProgressSession } from "./_utils/progress-cache";
import { getRequestProgressDateContext } from "./get-request-date-context";
import { isLearningDay } from "./progress-metrics";

export async function getStudiedToday(timeZone?: string): Promise<boolean> {
  "use cache: private";

  const [session, dateContext] = await Promise.all([
    getProgressSession(),
    getRequestProgressDateContext(timeZone),
  ]);

  if (!session) {
    return false;
  }

  const today = await readDayProgress(session.user.id, toIsoDate(dateContext.currentDate));

  return today ? isLearningDay(today) : false;
}
