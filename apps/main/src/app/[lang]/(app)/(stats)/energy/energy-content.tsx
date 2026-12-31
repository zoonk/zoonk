import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getSession } from "@zoonk/core/users/get-session";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { EnergyChart, EnergyChartSkeleton } from "./energy-chart";
import { ENERGY_TODAY_CLASS, EnergyToday } from "./energy-today";

export async function EnergyContent() {
  const [data, session] = await Promise.all([loadOptionalData(getEnergyData), getSession()]);

  if (!(data && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={MENU_URLS.energy} />;
  }

  return (
    <ProgressContent>
      <EnergyToday currentEnergy={data.currentEnergy} />
      <EnergyChart days={data.days} />
    </ProgressContent>
  );
}

export function EnergyContentSkeleton() {
  return (
    <ProgressContent aria-hidden="true">
      <div className={ENERGY_TODAY_CLASS}>
        <Skeleton className="h-13 w-24 rounded-xl sm:h-15 sm:w-28" />
        <Skeleton className="h-12 w-40" />
      </div>
      <EnergyChartSkeleton />
    </ProgressContent>
  );
}
