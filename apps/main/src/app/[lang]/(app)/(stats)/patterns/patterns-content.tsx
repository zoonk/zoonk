import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getMenu } from "@/lib/menu";
import {
  type ScorePatternsData,
  getCurrentUserScorePatterns,
} from "@zoonk/core/progress/get-score-patterns";
import { MIN_PATTERN_ANSWERS, type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { getSession } from "@zoonk/core/users/get-session";
import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CrownIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { PatternChartSkeleton, PatternLegend } from "./pattern-chart";
import { WeekPatterns } from "./pattern-charts";
import { getBestDayName } from "./pattern-summary";
import { TimeRings } from "./time-rings";

function renderDay(chunks: React.ReactNode) {
  return (
    <span className="inline-block max-w-full wrap-anywhere first-letter:uppercase">{chunks}</span>
  );
}

function renderUnit(chunks: React.ReactNode) {
  return <span className={QUANTITY_UNIT_CLASS}>{chunks}</span>;
}

/** The best day as the page's one number; with no day ahead, what the answers say instead. */
async function PatternsFinding({ patterns }: { patterns: ScorePatternsData }) {
  const [t, dayName] = await Promise.all([getExtracted(), getBestDayName(patterns.dayVerdict)]);

  if (patterns.dayVerdict.kind === "even") {
    return (
      <p className="text-readout" data-slot="patterns-finding">
        {t.rich({
          description:
            "The patterns page's readout when the learner scores about the same on every weekday: “Same” big, then a small label.",
          message: "<big>Same</big><small> every day</small>",
          values: { big: renderDay, small: renderUnit },
        })}
      </p>
    );
  }

  if (!dayName) {
    return (
      <p className="text-lg font-medium" data-slot="patterns-finding">
        {t("Answer more questions to see when you do best.")}
      </p>
    );
  }

  return (
    <div
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1"
      data-slot="patterns-finding"
    >
      <CrownIcon
        aria-hidden="true"
        className="text-success size-8 @max-2xs:row-start-2 @max-2xs:size-5"
      />
      <p className="text-readout wrap-anywhere first-letter:uppercase @max-2xs:col-span-2">
        {dayName}
      </p>
      <p className="text-muted-foreground col-start-2 text-sm font-medium">{t("Best day")}</p>
    </div>
  );
}

function hasTooFewAnswers(pattern: ScorePerformance) {
  return pattern.totalAnswers < MIN_PATTERN_ANSWERS;
}

/**
 * One line says what a dash means: under both charts when a weekday has one, and under the times
 * when only they do, so it never sits beside a chart without a dash.
 */
export async function PatternsContent() {
  const [resource, session] = await Promise.all([
    loadOptionalData(getCurrentUserScorePatterns),
    getSession(),
  ]);

  const patterns = resource?.patterns;

  if (!(patterns && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={getMenu("patterns").url} />;
  }

  const weekHasDash = patterns.weekdays.some(hasTooFewAnswers);
  const timesHaveDash = patterns.times.some(hasTooFewAnswers);

  return (
    <ProgressContent className="@container">
      <PatternsFinding patterns={patterns} />

      <div className="flex flex-col gap-3">
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
          <WeekPatterns patterns={patterns.weekdays} verdict={patterns.dayVerdict} />
          <TimeRings
            legend={timesHaveDash && !weekHasDash}
            patterns={patterns.times}
            verdict={patterns.timeVerdict}
          />
        </div>

        {weekHasDash && <PatternLegend />}
      </div>
    </ProgressContent>
  );
}

export function PatternsContentSkeleton() {
  return (
    <ProgressContent aria-hidden="true">
      <Skeleton className="h-12 w-64 max-w-full" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <PatternChartSkeleton columns={7} titleClassName="w-36" />
        <Skeleton className="h-45 w-full rounded-lg" />
      </div>
    </ProgressContent>
  );
}
