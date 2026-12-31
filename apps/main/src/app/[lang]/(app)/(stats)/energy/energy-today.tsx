import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted, getFormatter } from "next-intl/server";

const PERCENT = 100;

const TODAY_CLASS = "flex flex-wrap items-center gap-x-5 gap-y-2";

/** Goes under the battery only where the text is set too large to sit beside it. */
const READOUT_CLASS = "flex min-w-0 flex-1 basis-40 flex-col gap-0.5";

export async function EnergyToday({ currentEnergy }: { currentEnergy: number }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const share = currentEnergy / PERCENT;

  return (
    <div className={TODAY_CLASS}>
      <EnergyBattery className="w-24 sm:w-28" share={share} size="object" />
      <div className={READOUT_CLASS}>
        <BigQuantity>
          {t({
            description:
              "[energy-level] The buddy's Energy now, as a big number, such as “72% today”.",
            message: "{percentage} today",
            values: {
              percentage: format.number(share, { maximumFractionDigits: 0, style: "percent" }),
            },
          })}
        </BigQuantity>
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under the big number on the Energy page, such as “72% today”: what the number measures. A label, never a question: it grows as the learner studies often and shrinks slowly when they stop.",
            message: "How strong your study habit is",
          })}
        </p>
      </div>
    </div>
  );
}

export function EnergyTodaySkeleton() {
  return (
    <div className={TODAY_CLASS}>
      <Skeleton className="h-13 w-24 rounded-xl sm:h-15 sm:w-28" />
      <div className={READOUT_CLASS}>
        <Skeleton className="h-11 w-40" />
        <Skeleton className="my-1 h-3 w-48" />
      </div>
    </div>
  );
}
