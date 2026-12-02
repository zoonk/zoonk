import { getAppLocale } from "@/i18n/locale";
import { type ScorePatternsData } from "@zoonk/core/progress/get-score-patterns";
import { MIN_PATTERN_ANSWERS } from "@zoonk/core/progress/score-performance";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
  type ChartPointDetail,
} from "@zoonk/ui/components/chart-inspector";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted, getFormatter } from "next-intl/server";
import { PROGRESS_CONTENT_SELECTOR } from "../_components/progress-content";
import { getScoreTimePeriodRange } from "./_utils/time-period";
import { getTimePeriodNames } from "./pattern-names";
import { TimePeriodIcon } from "./time-period-icon";

const PERCENT = 100;
const TITLE_ID = "time-rings-title";

/** Core counts periods from midnight; a learner's day runs from the morning to the night after it. */
const DAY_ORDER = [1, 2, 3, 0] as const;

const RING_CLASS = "size-12";

function TimeRing({ counted, period, score }: { counted: boolean; period: number; score: number }) {
  if (!counted) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          RING_CLASS,
          "border-faint text-muted-foreground flex items-center justify-center rounded-full border-[1.5px] border-dashed [&>svg]:size-4",
        )}
      >
        <TimePeriodIcon period={period} />
      </span>
    );
  }

  return (
    <ProgressRing className={RING_CLASS} share={score / PERCENT}>
      <span className="font-mono text-xs font-medium tabular-nums">{Math.round(score)}</span>
    </ProgressRing>
  );
}

/**
 * One ring per time of day, filled to its share right. A time without enough answers is a dashed
 * circle with its icon; its hours and answers show on a tap.
 */
export async function TimeRings({
  patterns,
  verdict,
}: {
  patterns: ScorePatternsData["times"];
  verdict: ScorePatternsData["timeVerdict"];
}) {
  const [t, format, locale, names] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getAppLocale(),
    getTimePeriodNames(),
  ]);

  const best = verdict.kind === "best" ? verdict.best.period : null;

  const times = DAY_ORDER.map((period) => {
    const pattern = patterns.find((item) => item.period === period);
    const answers = pattern?.totalAnswers ?? 0;

    return {
      answers,
      counted: answers >= MIN_PATTERN_ANSWERS,
      name: names.at(period) ?? "",
      pattern,
      period,
      range: getScoreTimePeriodRange({ locale, period }),
      score: pattern?.score ?? 0,
    };
  });

  const details = times.map((time): ChartPointDetail => [
    `${time.name} · ${time.range}`,
    time.counted
      ? format.number(time.score / PERCENT, { maximumFractionDigits: 0, style: "percent" })
      : t("Not enough answers yet"),
    t("{count, plural, =0 {No answers} one {# answer} other {# answers}}", { count: time.answers }),
  ]);

  return (
    <PageSection aria-labelledby={TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={TITLE_ID}>{t("By time of day")}</PageSectionTitle>
      </PageSectionHeader>

      <ChartInspector
        defaultIndex={Math.max(
          0,
          times.findIndex((time) => time.period === best),
        )}
        details={details}
      >
        <ChartInspectorPoints aria-labelledby={TITLE_ID}>
          <ul className="grid grid-cols-4">
            {times.map((time, index) => (
              <ChartInspectorPoint
                className="data-active:bg-muted flex min-w-0 flex-col items-center gap-2 rounded-lg py-2"
                index={index}
                key={time.period}
                render={<li />}
              >
                <span className="sr-only">{details[index]?.join(", ")}</span>
                <TimeRing counted={time.counted} period={time.period} score={time.score} />
                <span
                  aria-hidden="true"
                  className={cn(
                    "max-w-full truncate px-0.5 text-xs leading-4",
                    time.period === best ? "text-foreground font-medium" : "text-muted-foreground",
                  )}
                >
                  {time.name}
                </span>
              </ChartInspectorPoint>
            ))}
          </ul>
        </ChartInspectorPoints>
        <ChartInspectorTooltip within={PROGRESS_CONTENT_SELECTOR} />
      </ChartInspector>
    </PageSection>
  );
}
