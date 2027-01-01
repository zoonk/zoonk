import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { getExtracted } from "next-intl/server";

/** Where Activity has its totals. Nothing until the first full day, so 0 never reads as a failure. */
export async function EnergyFullDays({ days }: { days: number }) {
  const t = await getExtracted();

  if (days === 0) {
    return null;
  }

  return (
    <p className="flex items-center gap-3 border-t pt-6">
      <EnergyBattery className="w-9" share={1} />
      <BigQuantity className="text-3xl">
        {t({
          description:
            "A total under the Energy page's calendar, after a small full battery, with its number drawn large: on how many days ever the learner's Energy was at 100%, such as “Full on 3 days”.",
          message: "{count, plural, one {Full on # day} other {Full on # days}}",
          values: { count: days },
        })}
      </BigQuantity>
    </p>
  );
}
