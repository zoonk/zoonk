import { type LearningActivityDay } from "@zoonk/core/progress/get-learning-activity";
import { StatsCalendar } from "../_components/stats-calendar";
import { getActivityDays } from "./activity-days";

const TITLE_ID = "activity-chart-title";

/** Blue means studied, as everywhere in the app. */
export async function ActivityCalendar({ days }: { days: LearningActivityDay[] }) {
  return <StatsCalendar {...await getActivityDays(days)} color="success" titleId={TITLE_ID} />;
}
