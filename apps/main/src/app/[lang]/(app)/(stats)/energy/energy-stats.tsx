import { type EnergyData } from "@zoonk/core/progress/energy";
import { StatTile, StatTiles } from "@zoonk/learn/_components/stat-tile";
import { BatteryFullIcon, ZapIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { STAT_PAGE_TILES_CLASS } from "../_components/stats-tiles";

const PERCENT = 100;

const DASH = "–";

export async function EnergyTiles({
  currentEnergy,
  insights,
}: {
  currentEnergy: number;
  insights: EnergyData["insights"];
}) {
  const t = await getExtracted();
  const format = await getFormatter();

  const fullDays = insights ? format.number(insights.fullEnergyDays) : DASH;

  return (
    <StatTiles className={STAT_PAGE_TILES_CLASS}>
      <StatTile
        detail={t("Today")}
        icon={<ZapIcon />}
        label={t("Energy")}
        tone="energy"
        value={format.number(currentEnergy / PERCENT, {
          maximumFractionDigits: 0,
          style: "percent",
        })}
      />
      <StatTile
        icon={<BatteryFullIcon />}
        label={t("Days at 100%")}
        tone="energy"
        value={fullDays}
      />
    </StatTiles>
  );
}
