import { MIN_PATTERN_ANSWERS, type ScorePerformance } from "@zoonk/core/progress/score-performance";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { CrownIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { PROGRESS_CONTENT_SELECTOR } from "../_components/progress-content";

const PERCENT = 100;

/** `--pattern-bar` is how tall a bar at 100% is. */
const CHART_CLASS = "grid [--pattern-bar:7rem] sm:[--pattern-bar:9rem]";

const COLUMN_CLASS = "flex min-w-0 flex-col items-center gap-2 pt-1 pb-2";

/** The 3rem above a full bar hold its value and the best column's crown. */
const PLOT_CLASS =
  "border-border flex h-[calc(var(--pattern-bar)+3rem)] w-full flex-col items-center justify-end gap-1 border-b";

const BAR_CLASS = "w-full max-w-8 shrink-0 rounded-t-meter";

const NAME_CLASS = "max-w-full truncate px-0.5 text-xs leading-4";

export const PATTERN_DASH = "–";

/** What a dash stands for, under the chart that shows one. */
export async function PatternLegend() {
  const t = await getExtracted();

  return (
    <p className="text-muted-foreground text-xs">
      {PATTERN_DASH} {t("Not enough answers yet")}
    </p>
  );
}

export type PatternColumnView = {
  best: boolean;
  id: string;
  name: string;
  pattern: ScorePerformance;
  shortName?: string;
};

export type PatternState = "best" | "counted" | "empty";

const PATTERN_STATE = {
  best: {
    bar: "bg-success",
    name: "text-foreground font-medium",
    value: "text-foreground font-semibold",
  },
  counted: { bar: "bg-success/45", name: "text-muted-foreground", value: "text-foreground" },
  empty: { bar: "", name: "text-muted-foreground", value: "text-muted-foreground" },
} as const satisfies Record<PatternState, Record<"bar" | "name" | "value", string>>;

export function getPatternState({
  best,
  pattern,
}: Pick<PatternColumnView, "best" | "pattern">): PatternState {
  if (pattern.totalAnswers < MIN_PATTERN_ANSWERS) {
    return "empty";
  }

  return best ? "best" : "counted";
}

function getColumnsStyle(count: number): React.CSSProperties {
  return { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` };
}

/** Keeps a malformed stored share inside the plot while the number still says what was stored. */
function getBarHeight(score: number): string {
  return `calc(var(--pattern-bar) * ${Math.min(PERCENT, Math.max(0, score)) / PERCENT})`;
}

/** A group's share right and the tooltip line under it, the same for a weekday and a time of day. */
export async function getPatternTexts(pattern: ScorePerformance) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);

  const answers = t("{count, plural, =0 {No answers} one {# answer} other {# answers}}", {
    count: pattern.totalAnswers,
  });

  // A group without answers says so instead of reading as 0%.
  if (pattern.totalAnswers === 0) {
    return { note: undefined, value: answers };
  }

  const value = format.number(pattern.score / PERCENT, {
    maximumFractionDigits: 0,
    style: "percent",
  });

  if (pattern.totalAnswers < MIN_PATTERN_ANSWERS) {
    return {
      note: t({
        description:
          "A chart tooltip's last line for a weekday or a time of day with fewer answers than it needs before its score counts as a pattern, such as “7 answers, needs 10 to count”.",
        message:
          "{count, plural, one {# answer} other {# answers}}, needs {minimum, number} to count",
        values: { count: pattern.totalAnswers, minimum: MIN_PATTERN_ANSWERS },
      }),
      value,
    };
  }

  return { note: answers, value };
}

function PatternColumn({
  bestLabel,
  column,
  index,
  note,
  value,
}: {
  bestLabel: string;
  column: PatternColumnView;
  index: number;
  note?: string;
  value: string;
}) {
  const state = getPatternState(column);
  const tone = PATTERN_STATE[state];

  const spoken = [state === "best" && bestLabel, column.name, value, note]
    .filter(Boolean)
    .join(", ");

  return (
    <ChartInspectorPoint
      className={cn("data-active:bg-muted rounded-lg", COLUMN_CLASS)}
      index={index}
      render={<li />}
    >
      <span className="sr-only">{spoken}</span>

      <span aria-hidden="true" className={PLOT_CLASS}>
        {state === "best" && (
          <span className="bg-success text-background flex size-6 shrink-0 items-center justify-center rounded-full">
            <CrownIcon className="size-3.5" />
          </span>
        )}

        <span className={cn("font-mono text-xs leading-4 tabular-nums", tone.value)}>
          {state === "empty" ? PATTERN_DASH : value}
        </span>

        {state !== "empty" && (
          <span
            className={cn("min-h-0.5", BAR_CLASS, tone.bar)}
            style={{ height: getBarHeight(column.pattern.score) }}
          />
        )}
      </span>

      <span aria-hidden="true" className={cn("first-letter:uppercase", NAME_CLASS, tone.name)}>
        {column.shortName ?? column.name}
      </span>
    </ChartInspectorPoint>
  );
}

export async function PatternChart({
  bestLabel,
  columns,
  detail,
  id,
  title,
}: {
  bestLabel: string;
  columns: PatternColumnView[];
  detail?: string;
  id: string;
  title: string;
}) {
  const points = await Promise.all(
    columns.map(async (column) => ({ column, ...(await getPatternTexts(column.pattern)) })),
  );

  const details = points.map(({ column, note, value }): ChartPointDetail => [
    column.name,
    value,
    note,
  ]);

  const bestIndex = columns.findIndex((column) => getPatternState(column) === "best");

  return (
    <PageSection aria-labelledby={id}>
      <PageSectionHeader>
        <PageSectionTitle id={id}>{title}</PageSectionTitle>
        {detail && <PageSectionDetail>{detail}</PageSectionDetail>}
      </PageSectionHeader>

      <ChartInspector defaultIndex={Math.max(0, bestIndex)} details={details}>
        <ChartInspectorPoints aria-labelledby={id}>
          <ul className={CHART_CLASS} style={getColumnsStyle(columns.length)}>
            {points.map(({ column, note, value }, index) => (
              <PatternColumn
                bestLabel={bestLabel}
                column={column}
                index={index}
                key={column.id}
                note={note}
                value={value}
              />
            ))}
          </ul>
        </ChartInspectorPoints>

        <ChartInspectorTooltip within={PROGRESS_CONTENT_SELECTOR} />
      </ChartInspector>
    </PageSection>
  );
}

function PatternColumnSkeleton() {
  return (
    <div className={COLUMN_CLASS}>
      <span className={PLOT_CLASS}>
        <Skeleton className={cn("h-[calc(var(--pattern-bar)*0.7)] rounded-b-none", BAR_CLASS)} />
      </span>
      <Skeleton className="h-4 w-7" />
    </div>
  );
}

export function PatternChartSkeleton({
  columns,
  titleClassName,
}: {
  columns: number;
  titleClassName: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className={cn("my-1 h-4", titleClassName)} />

      <div className={CHART_CLASS} style={getColumnsStyle(columns)}>
        {Array.from({ length: columns }, (_, index) => (
          <PatternColumnSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
