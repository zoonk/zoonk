import { loadOptionalData } from "@/data/_utils/load-optional-data";
import {
  type ScorePatternsData,
  getCurrentUserScorePatterns,
} from "@zoonk/core/progress/get-score-patterns";
import { MIN_PATTERN_ANSWERS, type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { getSession } from "@zoonk/core/users/get-session";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CrownIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { PatternChartSkeleton, PatternLegend } from "./pattern-chart";
import { WeekPatterns } from "./pattern-charts";
import { getDayFinding } from "./pattern-summary";
import { TimeRings } from "./time-rings";

async function PatternsFinding({ patterns }: { patterns: ScorePatternsData }) {
  const [t, finding] = await Promise.all([getExtracted(), getDayFinding(patterns.dayVerdict)]);

  if (!finding.names) {
    return (
      <p className="text-lg font-medium" data-slot="patterns-finding">
        {finding.value ?? t("Answer more questions to see when you do best.")}
      </p>
    );
  }

  return (
    <div className="@container flex flex-col gap-1" data-slot="patterns-finding">
      {finding.names.map((day) => (
        <div key={day} className="flex items-center gap-3">
          <CrownIcon aria-hidden="true" className="text-success size-8 shrink-0" />
          <p
            className={
              finding.names.length === 1
                ? "text-readout wrap-anywhere [--readout-max:12cqi] first-letter:uppercase"
                : "text-readout text-[min(1.875rem,10cqi)] wrap-anywhere first-letter:uppercase"
            }
          >
            {day}
          </p>
        </div>
      ))}
      <p className="text-muted-foreground ps-11 text-sm font-medium">{finding.title}</p>
    </div>
  );
}

function hasTooFewAnswers(pattern: ScorePerformance) {
  return pattern.totalAnswers < MIN_PATTERN_ANSWERS;
}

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
    <ProgressContent>
      <PatternsFinding patterns={patterns} />

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <div className="flex min-w-0 flex-col gap-3">
          <WeekPatterns patterns={patterns.weekdays} verdict={patterns.dayVerdict} />
          {weekHasDash && <PatternLegend />}
        </div>
        <TimeRings
          legend={timesHaveDash}
          patterns={patterns.times}
          verdict={patterns.timeVerdict}
        />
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
