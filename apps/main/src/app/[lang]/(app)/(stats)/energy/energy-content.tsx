import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getSession } from "@zoonk/core/users/get-session";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { EnergyCalendar } from "./energy-calendar";
import { EnergyHowItWorks } from "./energy-how-it-works";
import { EnergyToday, EnergyTodaySkeleton } from "./energy-today";

export async function EnergyContent() {
  const [data, session] = await Promise.all([loadOptionalData(getEnergyData), getSession()]);

  if (!(data && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={MENU_URLS.energy} />;
  }

  return (
    <ProgressContent>
      <EnergyToday currentEnergy={data.currentEnergy} />
      <EnergyCalendar days={data.days} />
      <EnergyHowItWorks />
    </ProgressContent>
  );
}

export function EnergyContentSkeleton() {
  return (
    <ProgressContent aria-hidden="true">
      <EnergyTodaySkeleton />
      <StatsCalendarSkeleton />
    </ProgressContent>
  );
}
