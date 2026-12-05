import { getAppLocale } from "@/i18n/locale";
import { type ScorePatternsData } from "@zoonk/core/progress/get-score-patterns";
import { GoalRing } from "@zoonk/learn/_components/goal-ring";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { PROGRESS_CONTENT_SELECTOR } from "../_components/progress-content";
import { getScoreTimePeriodRange } from "./_utils/time-period";
import {
  PATTERN_DASH,
  PatternLegend,
  type PatternState,
  getPatternState,
  getPatternTexts,
} from "./pattern-chart";
import { getTimePeriodNames } from "./pattern-names";
import { TimePeriodIcon } from "./time-period-icon";

const PERCENT = 100;
const TITLE_ID = "time-rings-title";

/** Core counts periods from midnight; a learner's day runs from the morning to the night after it. */
const DAY_ORDER = [1, 2, 3, 0] as const;

/** The ring and the icon it holds, which `GoalRing` draws at a week row's size. */
const RING_CLASS = "size-14 [&>svg:not(:first-child)]:size-5";

function TimeRing({
  period,
  score,
  state,
}: {
  period: number;
  score: number;
  state: PatternState;
}) {
  if (state === "empty") {
    return (
      <span
        aria-hidden="true"
        className="border-faint text-muted-foreground flex size-14 items-center justify-center rounded-full border-[1.5px] border-dashed [&>svg]:size-5"
      >
        <TimePeriodIcon period={period} />
      </span>
    );
  }

  return (
    <GoalRing
      className={cn(RING_CLASS, state === "best" ? "text-foreground" : "text-muted-foreground")}
      quiet={state !== "best"}
      share={score / PERCENT}
    >
      <TimePeriodIcon period={period} />
    </GoalRing>
  );
}

type TimeView = {
  label: string;
  name: string;
  note?: string;
  period: number;
  range: string;
  score: number;
  state: PatternState;
  value: string;
};

function TimeColumn({
  bestLabel,
  index,
  time,
}: {
  bestLabel: string;
  index: number;
  time: TimeView;
}) {
  const best = time.state === "best";

  return (
    <ChartInspectorPoint
      className="data-active:bg-muted flex min-w-0 flex-col items-center rounded-lg py-2"
      index={index}
      render={<li />}
    >
      <span className="sr-only">
        {[best && bestLabel, time.label, time.value, time.note].filter(Boolean).join(", ")}
      </span>

      <TimeRing period={time.period} score={time.score} state={time.state} />

      <span aria-hidden="true" className="mt-3 flex">
        {time.state === "empty" ? (
          <span className="text-readout text-muted-foreground text-2xl">{PATTERN_DASH}</span>
        ) : (
          <BigQuantity className="text-2xl">{time.value}</BigQuantity>
        )}
      </span>

      <span
        aria-hidden="true"
        className={cn(
          "mt-1 max-w-full truncate px-0.5 text-xs leading-4",
          best ? "text-foreground font-medium" : "text-muted-foreground",
        )}
      >
        {time.name}
      </span>

      <span
        aria-hidden="true"
        className="text-faint max-w-full text-center font-mono text-xs leading-4 tabular-nums"
      >
        {time.range}
      </span>
    </ChartInspectorPoint>
  );
}

/**
 * One ring per time of day, filled to its share right around the time's icon: solid for the best
 * time and quieter for the others, as the bars are. A time without enough answers is a dashed
 * circle; its answers show on a tap.
 */
export async function TimeRings({
  legend,
  patterns,
  verdict,
}: {
  /** Says what a dash means here, when no weekday shows one. */
  legend: boolean;
  patterns: ScorePatternsData["times"];
  verdict: ScorePatternsData["timeVerdict"];
}) {
  const [t, locale, names] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getTimePeriodNames(),
  ]);

  const best = verdict.kind === "best" ? verdict.best.period : null;

  const times = await Promise.all(
    DAY_ORDER.flatMap((period) => patterns.filter((pattern) => pattern.period === period)).map(
      async (pattern): Promise<TimeView> => {
        const { period } = pattern;
        const range = getScoreTimePeriodRange({ locale, period });

        return {
          ...(await getPatternTexts(pattern)),
          label: `${names.at(period) ?? ""} · ${range}`,
          name: names.at(period) ?? "",
          period,
          range,
          score: pattern.score,
          state: getPatternState({ best: period === best, pattern }),
        };
      },
    ),
  );

  const details = times.map((time): ChartPointDetail => [time.label, time.value, time.note]);

  return (
    <PageSection aria-labelledby={TITLE_ID} className="@container">
      <PageSectionHeader>
        <PageSectionTitle id={TITLE_ID}>{t("By time of day")}</PageSectionTitle>
      </PageSectionHeader>

      <ChartInspector
        defaultIndex={Math.max(
          0,
          times.findIndex((time) => time.state === "best"),
        )}
        details={details}
      >
        <ChartInspectorPoints aria-labelledby={TITLE_ID}>
          <ul className="grid grid-cols-2 gap-y-2 @xs:grid-cols-4">
            {times.map((time, index) => (
              <TimeColumn bestLabel={t("Best time")} index={index} key={time.period} time={time} />
            ))}
          </ul>
        </ChartInspectorPoints>
        <ChartInspectorTooltip within={PROGRESS_CONTENT_SELECTOR} />
      </ChartInspector>

      {legend && <PatternLegend />}
    </PageSection>
  );
}
