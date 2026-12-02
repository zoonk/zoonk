import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getMenu } from "@/lib/menu";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getSession } from "@zoonk/core/users/get-session";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted, getFormatter } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { EnergyChart, EnergyChartSkeleton } from "./energy-chart";

const PERCENT = 100;

const HERO_CLASS = "flex items-center gap-5";

/** Today's Energy as its battery beside the number. */
async function EnergyToday({ currentEnergy }: { currentEnergy: number }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const share = currentEnergy / PERCENT;

  return (
    <div className={HERO_CLASS}>
      <EnergyBattery className="w-24 sm:w-28" share={share} size="object" />
      <BigQuantity className="text-5xl">
        {t({
          description: "The buddy's Energy now, as a big number, such as “72% today”.",
          message: "{percentage} today",
          values: {
            percentage: format.number(share, { maximumFractionDigits: 0, style: "percent" }),
          },
        })}
      </BigQuantity>
    </div>
  );
}

export async function EnergyContent() {
  const [data, session] = await Promise.all([loadOptionalData(getEnergyData), getSession()]);

  if (!(data && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={getMenu("energy").url} />;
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
      <div className={HERO_CLASS}>
        <Skeleton className="h-13 w-24 rounded-xl sm:h-15 sm:w-28" />
        <Skeleton className="h-12 w-40" />
      </div>
      <EnergyChartSkeleton />
    </ProgressContent>
  );
}
