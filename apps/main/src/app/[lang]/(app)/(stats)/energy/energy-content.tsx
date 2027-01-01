import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { AuthGate } from "@zoonk/learner-web/components/auth-gate";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { ProgressContent } from "../_components/progress-content";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { EnergyCalendar } from "./energy-calendar";
import { EnergyFullDays } from "./energy-full-days";
import { EnergyHowItWorks } from "./energy-how-it-works";
import { EnergyToday, EnergyTodaySkeleton } from "./energy-today";

export async function EnergyContent() {
  const data = await getEnergyData();

  if (!data) {
    return <AuthGate next={MENU_URLS.energy} />;
  }

  return (
    <ProgressContent>
      <EnergyToday currentEnergy={data.currentEnergy} />
      <EnergyCalendar days={data.days} />
      <EnergyFullDays days={data.insights?.fullEnergyDays ?? 0} />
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
