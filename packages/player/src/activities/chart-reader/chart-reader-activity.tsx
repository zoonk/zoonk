"use client";

import { useAppLocale, useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { displayDigits, useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getHourFormatter } from "@zoonk/utils/date-format";
import { niceDomain, niceTicks } from "@zoonk/utils/plot-scale";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import {
  ActivityPlot,
  ActivityPlotBand,
  ActivityPlotGridY,
  ActivityPlotLine,
} from "../_components/activity-plot";
import { ActivityPlotAxisX } from "../_components/activity-plot-axis";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { hidesAskedTotal } from "../_utils/hides-asked-total";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { SpanMarks } from "./span-marks";

const selectedSchema = z.array(z.string());

type ChartReaderProps = ActivityRendererProps<"chartReader">;
type Fields = ChartReaderProps["content"]["fields"];

const PLOT_HEIGHT = 184;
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

/** The spans a screen marks on the line, and the ones whose change it also says. */
function spansOf({
  content,
  isShown,
  phase,
  selected,
}: Pick<ChartReaderProps, "content" | "phase"> & {
  /** The learner pressed to see a span measured, before their own. */
  isShown: boolean;
  selected: readonly string[];
}) {
  const { fields } = content;
  const targetId = askedSpan(content);

  if (isShown) {
    const example = fields.spans.find(({ id }) => id !== targetId);
    return { measured: example ? [example] : [], shown: example ? [example] : [] };
  }

  // With one span asked about, it's already marked: finding it was never the work.
  if (phase !== "explore" && targetId !== null) {
    const asked = fields.spans.filter(({ id }) => id === targetId);
    return { measured: phase === "checked" ? asked : [], shown: asked };
  }

  const shown = fields.spans.filter(({ id }) => selected.includes(id));
  return { measured: hidesAskedTotal({ check: content.check, phase }) ? [] : shown, shown };
}

/**
 * A line chart. Before the question the learner watches one of its spans measured (`preview`).
 * Then the span asked about is marked with what the line reads at each end, and working out the
 * change is theirs, so the measure waits for the check.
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
  const [isMeasured, setIsMeasured] = useState(false);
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

  const { measured: measuredSpans, shown: shownSpans } =
    preview && !isMeasured
      ? { measured: [], shown: [] }
      : spansOf({ content, isShown: preview, phase, selected });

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
            <SpanMarks
              change={value === null ? null : formatMeasure(value)}
              key={span.id}
              reading={reading}
              span={span}
              yAt={(x) => pointAt(fields, x)}
            />
          );
        })}
      </ActivityPlot>

      {!preview && (phase === "explore" || targetId === null) && (
        <ActivitySelectGrid label={t("Parts of the chart to measure")}>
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
      )}

      {preview && !isMeasured && (
        <ActivityBarAction onPress={() => setIsMeasured(true)} plays>
          {t({
            description:
              "Shows how something is measured on a chart, before the learner does the next one.",
            message: "Show me",
          })}
        </ActivityBarAction>
      )}

      {preview &&
        measuredSpans.map(({ from, id, label, to }) => (
          <TryResult
            key={id}
            line={`${reading(from)} → ${reading(to)}`}
            tone="neutral"
            word={`${label}: ${formatMeasure(measure(id) ?? 0)}`}
          />
        ))}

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
        {shownSpans
          .map(({ from, to }) => [from, to].map((x) => `${formatX(x)}: ${reading(x)}.`).join(space))
          .join(space)}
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
