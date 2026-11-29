import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getMenu } from "@/lib/menu";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getSession } from "@zoonk/core/users/get-session";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { StatTilesSkeleton } from "../_components/stats-tiles";
import { EnergyChart } from "./energy-chart";
import { EnergyTiles } from "./energy-stats";

export async function EnergyContent() {
  const [data, session] = await Promise.all([loadOptionalData(getEnergyData), getSession()]);

  if (!(data && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={getMenu("energy").url} />;
  }

  return (
    <ProgressContent>
      <EnergyTiles currentEnergy={data.currentEnergy} insights={data.insights} />
      <EnergyChart days={data.days} />
    </ProgressContent>
  );
}

export function EnergyContentSkeleton() {
  return (
    <ProgressContent>
      <StatTilesSkeleton className="sm:grid-cols-3" count={2} detailed={1} />
      <StatsCalendarSkeleton />
    </ProgressContent>
  );
}
