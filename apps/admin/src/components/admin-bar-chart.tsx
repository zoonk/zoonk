import { type ChartValueFormat, formatChartTick, formatChartValue } from "@/lib/chart-format";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { cn } from "@zoonk/ui/lib/utils";
import { formatTicks, getChartValueAxis, niceDomain, niceTicks } from "@zoonk/utils/plot-scale";

type ChartPoint = { date?: string; label: string; value: number | null };

const TARGET_STEPS = 4;
// oxlint-disable-next-line eslint/no-magic-numbers -- Quarters of a percent axis.
const PERCENT_TICKS = [0, 25, 50, 75, 100];

const MINUTE = 60;
const HOUR = 3600;
// oxlint-disable-next-line eslint/no-magic-numbers -- Round steps of a clock: 1, 5, 10, 15 and 30 minutes, then hours.
const TIME_STEPS = [1, 5, 10, 15, 30].map((minutes) => minutes * MINUTE);
// oxlint-disable-next-line eslint/no-magic-numbers -- Round hours at each order of magnitude.
const HOUR_STEPS = [1, 2, 5, 10];

/** A duration axis steps in round times (15 minutes, an hour), never in tenths of an hour. */
function getTimeTicks(maximumValue: number): number[] {
  const rough = Math.max(maximumValue, MINUTE) / TARGET_STEPS;
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(rough / HOUR)));
  const hours = HOUR_STEPS.map((factor) => factor * HOUR * magnitude);
  const step = [...TIME_STEPS, ...hours].find((time) => time >= rough) ?? HOUR;
  const count = Math.max(1, Math.ceil(maximumValue / step));

  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

function getValueAxis({ format, points }: { format: ChartValueFormat; points: ChartPoint[] }) {
  const values = points.map((point) => point.value ?? 0);

  if (format === "number") {
    return getChartValueAxis({ axisStart: null, chart: "bar", series: [{ values }] });
  }

  if (format === "usd") {
    const domain = niceDomain(values);
    return { domain, ticks: niceTicks(domain) };
  }

  const ticks = format === "duration" ? getTimeTicks(Math.max(0, ...values)) : PERCENT_TICKS;
  return { domain: [0, ticks.at(-1) ?? 1] as const, ticks };
}

const BAR_CENTER = 0.5;
const PHONE_LABELS = 3;
const TABLET_LABELS = 6;
const DESKTOP_LABELS = 10;

function DateLabels({
  className,
  limit,
  points,
}: {
  className: string;
  limit: number;
  points: ChartPoint[];
}) {
  const step = Math.max(1, Math.ceil(points.length / limit));

  return (
    <div aria-hidden="true" className={cn("absolute inset-x-0 top-full mt-2", className)}>
      {points.map(({ date, label }, index) =>
        index % step === 0 ? (
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap"
            key={date ?? label}
            style={{
              left: `clamp(1.875rem, ${((index + BAR_CENTER) / points.length) * 100}%, 100% - 1.875rem)`,
            }}
          >
            {label}
          </span>
        ) : null,
      )}
    </div>
  );
}

export function AdminBarChart({
  className,
  format,
  label,
  points,
}: {
  className: string;
  format: ChartValueFormat;
  label: string;
  points: ChartPoint[];
}) {
  const { domain, ticks } = getValueAxis({ format, points });

  const labels =
    format === "duration" || format === "percent"
      ? ticks.map((value) => formatChartTick({ format, value }))
      : formatTicks({
          axis: "y",
          format: (value, options) => formatChartTick({ format, value, ...options }),
          ticks,
        });

  const details = points.map(({ label: date, value }): ChartPointDetail => [
    date,
    formatChartValue({ format, value }),
  ]);

  return (
    <figure
      aria-label={label}
      className={cn(
        "text-muted-foreground text-2xs grid grid-cols-[auto_1fr] gap-x-3 overflow-clip pt-2 pb-7 tabular-nums",
        className,
      )}
      data-slot="admin-bar-chart"
    >
      {ticks.map((tick, index) => (
        <span
          aria-hidden="true"
          className="relative col-start-1 row-start-1 translate-y-1/2 self-end text-end whitespace-nowrap after:absolute after:inset-s-full after:top-1/2 after:ms-3 after:h-px after:w-screen after:bg-(--viz-grid)"
          key={tick}
          style={{ bottom: `${(tick / domain[1]) * 100}%` }}
        >
          {labels[index]}
        </span>
      ))}
      <div className="@container relative col-start-2 row-start-1">
        <ChartInspector details={details}>
          <ChartInspectorPoints aria-label={label} className="flex h-full focus-visible:ring-inset">
            {points.map(({ date, label: pointLabel, value }, index) => (
              <ChartInspectorPoint
                className="data-active:bg-muted flex min-w-0 flex-1 items-end justify-center"
                index={index}
                key={date ?? pointLabel}
              >
                <span
                  className="bg-foreground w-4/5 max-w-6 rounded-t-sm"
                  style={{ height: `${((value ?? 0) / domain[1]) * 100}%` }}
                />
              </ChartInspectorPoint>
            ))}
          </ChartInspectorPoints>
          <ChartInspectorTooltip plot />
        </ChartInspector>
        <DateLabels className="@md:hidden" limit={PHONE_LABELS} points={points} />
        <DateLabels
          className="hidden @md:block @3xl:hidden"
          limit={TABLET_LABELS}
          points={points}
        />
        <DateLabels className="hidden @3xl:block" limit={DESKTOP_LABELS} points={points} />
      </div>
    </figure>
  );
}
