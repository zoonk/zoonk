import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { getExtracted, getFormatter } from "next-intl/server";

const PERCENT = 100;

export const ENERGY_TODAY_CLASS = "flex flex-wrap items-center gap-5";

/** Today's Energy as its battery beside the number. */
export async function EnergyToday({ currentEnergy }: { currentEnergy: number }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const share = currentEnergy / PERCENT;

  return (
    <div className="flex flex-col gap-2">
      <div className={ENERGY_TODAY_CLASS}>
        <EnergyBattery className="w-24 sm:w-28" share={share} size="object" />
        <BigQuantity className="text-5xl">
          {t({
            description:
              "[energy-level] The buddy's Energy now, as a big number, such as “72% today”.",
            message: "{percentage} today",
            values: {
              percentage: format.number(share, { maximumFractionDigits: 0, style: "percent" }),
            },
          })}
        </BigQuantity>
      </div>
      <p className="text-muted-foreground text-sm">
        {t("Right answers charge your buddy’s battery. Mistakes and days off drain it.")}
      </p>
    </div>
  );
}
