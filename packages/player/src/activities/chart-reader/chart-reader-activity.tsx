"use client";

import { useAppLocale, useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { displayDigits, useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getHourFormatter } from "@zoonk/utils/date-format";
import { niceDomain, niceTicks } from "@zoonk/utils/plot-scale";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import {
  ActivityPlot,
  ActivityPlotBand,
  ActivityPlotDot,
  ActivityPlotGridY,
  ActivityPlotLabel,
  ActivityPlotLine,
} from "../_components/activity-plot";
import { ActivityPlotAxisX } from "../_components/activity-plot-axis";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { hidesAskedTotal } from "../_utils/hides-asked-total";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";

const selectedSchema = z.array(z.string());

type ChartReaderProps = ActivityRendererProps<"chartReader">;
type Fields = ChartReaderProps["content"]["fields"];

const PLOT_HEIGHT = 184;
const ENDPOINT_RADIUS = 4.5;
const DELTA_OFFSET = -12;
const PLAIN_NUMBER_LIMIT = 10_000;

function isPlainAxis(values: readonly number[]): boolean {
  return values.every((value) => Number.isInteger(value) && Math.abs(value) < PLAIN_NUMBER_LIMIT);
}

/** A rate's unit is the numeric question's own ("clicks/second"); the chart doesn't name x's unit. */
function useFormatMeasure({ check, fields }: ChartReaderProps["content"]) {
  const format = useFormatNumber();

  return (value: number) => {
    if (fields.statistic === "percentChange") {
      return format(value, { signed: true, unit: "%" });
    }

    if (fields.statistic === "ratePerUnit") {
      return format(value, { unit: check.kind === "numeric" ? check.unit : undefined });
    }

    return format(value, { signed: true, unit: fields.yUnit });
  };
}

/** Core's target: the span the check names, or the first when a number is asked of none. */
function askedSpan({ check, fields }: ChartReaderProps["content"]): string | null {
  if (check.kind === "interaction" || check.kind === "explore") {
    return null;
  }

  const asksNumber =
    check.kind === "numeric" || check.options.some((option) => option.value !== undefined);

  return check.output ?? (asksNumber ? (fields.spans[0]?.id ?? null) : null);
}

const MAX_READING_DIGITS = 6;

/** The decimals a reading was written with, so 10.01 → 10.04 doesn't read 10 → 10. */
function readingDigits(value: number, unit?: string): number {
  const own = Array.from({ length: MAX_READING_DIGITS + 1 }, (_, digits) => digits).find(
    (digits) => Number(value.toFixed(digits)) === value,
  );

  return Math.max(own ?? MAX_READING_DIGITS, displayDigits(value, unit));
}

function pointAt(fields: Fields, x: number): number {
  return fields.points.find((point) => point.x === x)?.y ?? 0;
}

/**
 * Measuring a span marks it and its two readings; the learner works out the change, so the
 * measure itself waits for the check, whether the question is typed or chosen. Checked, only the
 * asked span is measured; exploring, every span the learner picks is.
 */
export function ChartReaderActivity({
  content,
  labelId,
  phase,
  preview = false,
}: ChartReaderProps) {
  const t = useExtracted();
  const format = useFormatNumber();
  const formatMeasure = useFormatMeasure(content);
  const space = useSentenceSpace();
  const { fields } = content;
  const [selected, setSelected] = usePracticeState<string[]>("selected", selectedSchema, []);
  const isChecked = phase === "checked";
  const xs = fields.points.map((point) => point.x);
  const xDomain = [Math.min(...xs), Math.max(...xs)] as const;

  const yDomain = niceDomain(
    fields.points.map((point) => point.y),
    { includeZero: false },
  );

  const measure = (spanId: string) => computeActivityValue(content, { output: spanId });
  const targetId = askedSpan(content);
  const plainX = isPlainAxis(xs);
  const locale = useAppLocale();
  const hour = fields.xIsHour ? getHourFormatter(locale) : null;

  const formatX = (value: number) =>
    hour
      ? hour.format(value * MS_PER_HOUR).toLocaleLowerCase(locale)
      : format(value, { grouping: !plainX });

  const hours = hour ? niceTicks(xDomain).filter((tick) => Number.isInteger(tick)) : null;

  function handleToggle(spanId: string) {
    setSelected((current) =>
      current.includes(spanId) ? current.filter((id) => id !== spanId) : [...current, spanId],
    );
  }

  const shownSpans = fields.spans.filter(
    (span) => selected.includes(span.id) || (isChecked && span.id === targetId),
  );

  const measuredSpans = hidesAskedTotal({ check: content.check, phase })
    ? []
    : shownSpans.filter((span) => !isChecked || targetId === null || span.id === targetId);

  const measuredIds = new Set(measuredSpans.map((span) => span.id));

  const reading = (x: number) => {
    const value = pointAt(fields, x);

    return format(value, {
      maximumFractionDigits: readingDigits(value, fields.yUnit),
      unit: fields.yUnit,
    });
  };

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityPlot
        height={PLOT_HEIGHT}
        xDomain={xDomain}
        xLabel={fields.xLabel}
        yDomain={yDomain}
        yLabel={fields.yLabel}
      >
        <ActivityPlotGridY
          format={(value) => format(value, { compact: true })}
          ticks={niceTicks(yDomain, 3)}
        />
        <ActivityPlotAxisX
          format={formatX}
          ticks={hours ?? niceTicks(xDomain, 3)}
          fallbackTicks={
            hours ? [hours.filter((_, index) => index % 2 === 0), hours.slice(0, 1)] : undefined
          }
        />

        {shownSpans.map((span) => (
          <ActivityPlotBand from={span.from} key={span.id} to={span.to} />
        ))}

        <ActivityPlotLine className="stroke-foreground stroke-2" points={fields.points} />

        {shownSpans.map((span) => {
          const value = measuredIds.has(span.id) ? measure(span.id) : null;

          return (
            <g key={span.id}>
              <ActivityPlotDot
                className="fill-viz-secondary"
                radius={ENDPOINT_RADIUS}
                x={span.from}
                y={pointAt(fields, span.from)}
              />
              <ActivityPlotDot
                className="fill-viz-secondary"
                radius={ENDPOINT_RADIUS}
                x={span.to}
                y={pointAt(fields, span.to)}
              />
              {value !== null && (
                <ActivityPlotLabel
                  anchor="middle"
                  className="fill-viz-secondary text-xs"
                  dy={DELTA_OFFSET}
                  x={(span.from + span.to) / 2}
                  y={Math.max(pointAt(fields, span.from), pointAt(fields, span.to))}
                >
                  {formatMeasure(value)}
                </ActivityPlotLabel>
              )}
            </g>
          );
        })}
      </ActivityPlot>

      <ActivitySelectGrid hidden={preview} label={t("Parts of the chart to measure")}>
        {fields.spans.map((span) => (
          <ActivitySelectGridItem
            className="items-end"
            disabled={isChecked}
            isSelected={selected.includes(span.id)}
            key={span.id}
            onToggle={() => handleToggle(span.id)}
          >
            {span.label}
            <span className="text-muted-foreground mt-1 block text-xs">
              {reading(span.from)}
              {" → "}
              {reading(span.to)}
            </span>
          </ActivitySelectGridItem>
        ))}
      </ActivitySelectGrid>

      <ActivityTextAlternative>
        {t("A line chart of {y} by {x}, from {start} at {firstX} to {end} at {lastX}.", {
          end: format(pointAt(fields, xDomain[1]), { unit: fields.yUnit }),
          firstX: formatX(xDomain[0]),
          lastX: formatX(xDomain[1]),
          start: format(pointAt(fields, xDomain[0]), { unit: fields.yUnit }),
          x: fields.xLabel,
          y: fields.yLabel,
        })}
        {space}
        {measuredSpans
          .map((span) => {
            const value = measure(span.id);

            return value === null
              ? ""
              : t("{span}: {change}.", { change: formatMeasure(value), span: span.label });
          })
          .join(space)}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
