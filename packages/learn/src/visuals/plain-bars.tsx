import { type ChartVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { MAX_FRACTION_DIGITS } from "@zoonk/utils/localized-number";
import { DataNote } from "../_components/data-note";
import { useFormatNumber } from "../_utils/use-format-number";

const WHOLE_PERCENT = 100;

export function isPlainChart({ chart, series }: ChartVisual): boolean {
  return chart === "bar" && series.length === 1 && !series[0]?.values.some((value) => value < 0);
}

/**
 * A chart with nothing to read but its rows: a name, a number and a bar, the longest standing out.
 * The screen's one line says what they mean, so it has no title and no axes. A person typed the
 * numbers, so every digit shows: “99.999%” rounded would claim “100%”.
 */
export function PlainBars({
  className,
  visual: { categories, fileId, fileName, series, source, sourceUrl, unit },
}: {
  className?: string;
  visual: ChartVisual;
}) {
  const format = useFormatNumber();
  const values = series[0]?.values ?? [];
  const largest = Math.max(0, ...values);
  // The track behind a share is the whole it's a share of.
  const whole = unit === "%" ? Math.max(WHOLE_PERCENT, largest) : largest;

  return (
    <div className={cn("flex w-full flex-col gap-3", className)} data-slot="plain-bars">
      <ul className="bg-card flex flex-col gap-5 rounded-xl border p-4 sm:p-5">
        {categories.map((category, index) => {
          const value = values[index] ?? 0;

          return (
            <li
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-2 text-base"
              key={category}
            >
              <span className="wrap-anywhere">{category}</span>
              <span className="font-medium tabular-nums">
                {format(value, {
                  maximumFractionDigits: MAX_FRACTION_DIGITS,
                  unit: unit ?? undefined,
                })}
              </span>
              <Meter className="col-span-2 h-2.5">
                <MeterFill
                  className={value === largest ? "bg-viz-accent" : "bg-muted-foreground/40"}
                  share={whole > 0 ? value / whole : 0}
                />
              </Meter>
            </li>
          );
        })}
      </ul>
      <DataNote fileId={fileId} fileName={fileName} isNamed source={source} url={sourceUrl} />
    </div>
  );
}
