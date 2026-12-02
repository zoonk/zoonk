import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getMenu } from "@/lib/menu";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getSession } from "@zoonk/core/users/get-session";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted, getFormatter } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { EnergyChart, EnergyChartSkeleton } from "./energy-chart";

const PERCENT = 100;

const HERO_CLASS = "flex items-center gap-5";

/** The buddy carries its Energy, so it stands beside today's number and meter. */
async function EnergyToday({ currentEnergy }: { currentEnergy: number }) {
  const [t, format, buddy] = await Promise.all([getExtracted(), getFormatter(), getLearnerBuddy()]);
  const share = currentEnergy / PERCENT;

  return (
    <div className={HERO_CLASS}>
      <BuddyArt buddy={buddy} className="[--buddy-height:4.5rem]" fit="ink" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <BigQuantity className="text-5xl">
          {t({
            description: "The buddy's Energy now, as a big number, such as “72% today”.",
            message: "{percentage} today",
            values: {
              percentage: format.number(share, { maximumFractionDigits: 0, style: "percent" }),
            },
          })}
        </BigQuantity>
        <Meter className="h-2">
          <MeterFill className="bg-energy" share={share} />
        </Meter>
      </div>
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
        <Skeleton className="size-18 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-12 w-40" />
          <Skeleton className="h-2 w-full" />
        </div>
      </div>
      <EnergyChartSkeleton />
    </ProgressContent>
  );
}
