"use client";

import { type ChartValueFormat, formatChartTick, formatChartValue } from "@/lib/chart-format";
import {
  ChartTooltipContent,
  ChartTooltipLabel,
  ChartTooltipValue,
} from "@zoonk/ui/components/chart-tooltip";
import { isValidChartPayload } from "@zoonk/utils/chart";
import { formatTicks, getChartValueAxis, niceDomain, niceTicks } from "@zoonk/utils/plot-scale";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type ChartPoint = { label: string; value: number | null };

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

/** The smallest text size (`text-2xs`), which an SVG label can't take from a class. */
const TICK_FONT_SIZE = 11.5;

/** Both axes in the text face; tabular figures keep the values ending on one edge. */
const TICK = {
  fill: "var(--muted-foreground)",
  fontSize: TICK_FONT_SIZE,
  style: { fontVariantNumeric: "tabular-nums" },
};

const BAR_CORNER = 4;
const BAR_RADIUS: [number, number, number, number] = [BAR_CORNER, BAR_CORNER, 0, 0];
const MAX_BAR_SIZE = 24;

function BarTooltip({
  active,
  format,
  payload,
}: {
  active?: boolean;
  format: ChartValueFormat;
  payload?: unknown;
}) {
  if (!active || !isValidChartPayload<ChartPoint>(payload)) {
    return null;
  }

  const point = payload[0].payload;

  return (
    <ChartTooltipContent>
      <ChartTooltipLabel>{point.label}</ChartTooltipLabel>
      <ChartTooltipValue>{formatChartValue({ format, value: point.value })}</ChartTooltipValue>
    </ChartTooltipContent>
  );
}

/**
 * Admin's one chart of a number over time: bars from zero in the text color, a hairline grid, value
 * labels on the chart's start edge and evenly spaced dates. Hovering a bar says its date and value.
 * Its caller sets the height (`className`) and names it (`label`).
 */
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

  const tickLabels = new Map(ticks.map((tick, index) => [tick, labels[index]]));

  return (
    <figure aria-label={label} className={className} data-slot="admin-bar-chart">
      <ResponsiveContainer height="100%" width="100%">
        <BarChart data={points} margin={{ bottom: 0, left: 0, right: 0, top: 8 }}>
          <CartesianGrid stroke="var(--viz-grid)" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="label"
            interval="equidistantPreserveStart"
            minTickGap={24}
            padding={{ left: 8, right: 8 }}
            tick={TICK}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis
            axisLine={false}
            domain={[...domain]}
            tick={TICK}
            tickFormatter={(value: number) => tickLabels.get(value) ?? ""}
            tickLine={false}
            ticks={ticks}
            width="auto"
          />
          <Tooltip
            content={<BarTooltip format={format} />}
            cursor={{ fill: "var(--muted)" }}
            isAnimationActive={false}
          />
          <Bar
            dataKey="value"
            fill="var(--foreground)"
            isAnimationActive={false}
            maxBarSize={MAX_BAR_SIZE}
            radius={BAR_RADIUS}
          />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
