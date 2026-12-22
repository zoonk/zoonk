import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getBeltLabel } from "@/lib/belt-colors";
import { type EnergyData } from "@zoonk/core/progress/energy";
import { type BeltLevelDetails } from "@zoonk/core/progress/get-belt-level";
import { getCurrentUserProgress } from "@zoonk/core/progress/get-current-user-progress";
import { getEnergyData } from "@zoonk/core/progress/get-energy-data";
import {
  type LearningActivityData,
  getLearningActivity,
} from "@zoonk/core/progress/get-learning-activity";
import {
  type ScorePatternsData,
  getCurrentUserScorePatterns,
} from "@zoonk/core/progress/get-score-patterns";
import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { AuthGate } from "@zoonk/learner-web/components/auth-gate";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { Belt } from "@zoonk/ui/components/belt";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { formatMetricPercent, formatWholeNumber } from "@zoonk/utils/number";
import { CalendarCheckIcon, CircleCheckIcon, CircleIcon, CrownIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { StatRow } from "../_components/stat-row";
import { getDayFinding } from "../patterns/pattern-summary";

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
    />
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

async function DaysStudiedRow({
  activity,
}: {
  activity: Pick<LearningActivityData, "learningDays"> | null;
}) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const learningDays = activity?.learningDays ?? 0;

  return (
    <StatRow
      href={getMenu("activity").url}
      mark={<CalendarCheckIcon aria-hidden="true" className="text-success" />}
      title={t("Days studied")}
      value={learningDays > 0 ? formatWholeNumber({ format, value: learningDays }) : DASH}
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
      title={t({
        description: "[accuracy-rate] The share of answers that were correct.",
        message: "Right answers",
      })}
      value={score ? formatMetricPercent({ format, value: score.score }) : DASH}
    />
  );
}

async function BestDayRow({ patterns }: { patterns: ScorePatternsData | null }) {
  const { title, value } = await getDayFinding(patterns?.dayVerdict);

  return (
    <StatRow
      href={getMenu("patterns").url}
      mark={<CrownIcon aria-hidden="true" className="text-muted-foreground" />}
      title={title}
      value={value ?? DASH}
    />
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
      <ListGroup className="@container">
        <LevelRow level={progress?.level ?? null} />
        <EnergyRow energy={studied ? energy : null} />
        <DaysStudiedRow activity={activity} />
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
      <Skeleton className="h-60 w-full rounded-lg" />
    </ProgressContent>
  );
}
