import { AuthGate } from "@/components/auth-gate";
import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getAppLocale } from "@/i18n/locale";
import { getBeltLabel } from "@/lib/belt-colors";
import { getMenu } from "@/lib/menu";
import { type EnergyData } from "@zoonk/core/progress/energy";
import { type BeltLevelDetails } from "@zoonk/core/progress/get-belt-level";
import { getCurrentUserProgress } from "@zoonk/core/progress/get-current-user-progress";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import { getLearningActivity } from "@zoonk/core/progress/get-learning-activity";
import {
  type ScorePatternsData,
  getCurrentUserScorePatterns,
} from "@zoonk/core/progress/get-score-patterns";
import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Belt } from "@zoonk/ui/components/belt";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { WEEKDAYS_FROM_MONDAY } from "@zoonk/utils/calendar-day";
import { formatMetricPercent } from "@zoonk/utils/number";
import { CircleCheckIcon, CircleIcon, CrownIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { StatRow, StatRowBars, StatRowMeter } from "../_components/stat-row";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { ActivityChart } from "../activity/activity-chart";
import { DaysStudied } from "../activity/activity-stats";
import { getScoreWeekdayShortLabel } from "../patterns/_utils/weekday";

const PERCENT = 100;
const DASH = "–";

async function LevelRow({ level }: { level: BeltLevelDetails | null }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const belt = level ? await getBeltLabel({ color: level.color }) : null;

  return (
    <StatRow
      href={getMenu("level").url}
      mark={
        level && belt ? (
          <Belt className="w-6" color={level.color} label={belt} />
        ) : (
          <CircleIcon aria-hidden="true" className="text-faint" />
        )
      }
      title={t("Level")}
      value={level ? format.number(level.level) : DASH}
    >
      <StatRowMeter
        className="bg-brain"
        share={level && !level.isMaxLevel ? level.progressInLevel / level.bpPerLevel : null}
      />
    </StatRow>
  );
}

async function EnergyRow({ energy }: { energy: Pick<EnergyData, "currentEnergy"> | null }) {
  const t = await getExtracted();
  const format = await getFormatter();

  const value = energy
    ? format.number(energy.currentEnergy / PERCENT, { maximumFractionDigits: 0, style: "percent" })
    : DASH;

  return (
    <StatRow
      href={getMenu("energy").url}
      mark={<EnergyBattery className="w-6" share={energy ? energy.currentEnergy / PERCENT : 0} />}
      title={t("Energy")}
      value={value}
    />
  );
}

async function RightAnswersRow({ score }: { score: ScorePerformance | null }) {
  const t = await getExtracted();
  const format = await getFormatter();

  return (
    <StatRow
      href={getMenu("score").url}
      mark={<CircleCheckIcon aria-hidden="true" className="text-success" />}
      title={t("Right answers")}
      value={score ? formatMetricPercent({ format, value: score.score }) : DASH}
    >
      <StatRowMeter className="bg-success" share={score ? score.score / PERCENT : null} />
    </StatRow>
  );
}

async function getBestDayValue(verdict: ScorePatternsData["dayVerdict"] | undefined) {
  if (verdict?.kind === "best") {
    return getScoreWeekdayShortLabel({
      dayOfWeek: verdict.best.dayOfWeek,
      locale: await getAppLocale(),
    });
  }

  if (verdict?.kind === "even") {
    const t = await getExtracted();

    return t({
      description:
        "The Statistics overview's Best day value when the learner scores about the same on every weekday, as the Patterns page's big “Same every day”. Keep it to one short word.",
      message: "Same",
    });
  }

  return DASH;
}

async function BestDayRow({ patterns }: { patterns: ScorePatternsData | null }) {
  const t = await getExtracted();
  const verdict = patterns?.dayVerdict;
  const best = verdict?.kind === "best" ? verdict.best.dayOfWeek : null;

  const shares = WEEKDAYS_FROM_MONDAY.map((weekday) => {
    const day = patterns?.weekdays.find((pattern) => pattern.dayOfWeek === weekday);
    return day && day.totalAnswers > 0 ? day.score / PERCENT : null;
  });

  const value = await getBestDayValue(verdict);

  return (
    <StatRow
      href={getMenu("patterns").url}
      mark={<CrownIcon aria-hidden="true" className="text-muted-foreground" />}
      title={t("Best day")}
      value={value}
    >
      <StatRowBars
        best={best === null ? null : WEEKDAYS_FROM_MONDAY.indexOf(best)}
        shares={patterns ? shares : []}
      />
    </StatRow>
  );
}

export async function StatsOverview() {
  const [progress, session, energy, activity, patterns] = await Promise.all([
    getCurrentUserProgress({ history: "lifetime" }),
    getSession(),
    loadOptionalData(getEnergyData),
    getLearningActivity({ history: "lifetime" }),
    loadOptionalData(() => getCurrentUserScorePatterns({ history: "lifetime" })),
  ]);

  if (!session) {
    return <AuthGate bar next={getMenu("stats").url} />;
  }

  const studied = Boolean(progress && (progress.activity.learningDays > 0 || progress.level));
  const t = await getExtracted();

  return (
    <ProgressContent>
      <div className="flex flex-col gap-4">
        <DaysStudied days={activity?.learningDays ?? 0} />
        {activity && <ActivityChart days={activity.days} />}
      </div>

      <ListGroup>
        <LevelRow level={progress?.level ?? null} />
        <EnergyRow energy={studied ? energy : null} />
        <RightAnswersRow score={progress?.score ?? null} />
        <BestDayRow patterns={patterns?.patterns ?? null} />
      </ListGroup>

      {!studied && (
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={getMenu("today").url}>{t("Start a lesson")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </ProgressContent>
  );
}

export function StatsOverviewSkeleton() {
  return (
    <ProgressContent aria-hidden="true">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-48" />
        <StatsCalendarSkeleton />
      </div>
      <Skeleton className="h-48 w-full rounded-lg" />
    </ProgressContent>
  );
}
