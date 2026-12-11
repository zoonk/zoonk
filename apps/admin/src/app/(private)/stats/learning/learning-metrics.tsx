import {
  getActiveLearnerAverages,
  getActiveLearnerRhythmTrend,
} from "@/data/stats/get-active-learner-rhythm";
import { getDaysStudiedTrend } from "@/data/stats/get-days-studied-trend";
import { formatChartValue } from "@/lib/chart-format";
import { AdminAnalysisTrend } from "../_components/admin-analysis-trend";
import { AdminMetricTrendChart } from "../_components/admin-metric-trend-chart";
import { buildMetricTrend, sumRows } from "../_utils/metric-trend";
import { type LearningAnalysisView } from "../_utils/stats-analysis";
import { type StatsPeriod } from "../_utils/stats-period";
import { MasteryAnalysis } from "./mastery-analysis";
import { RetentionAnalysis } from "./retention-analysis";

type Rhythm = "daily" | "weekly";

const RHYTHM_COPY = {
  daily: {
    description:
      "Learners who finished a lesson, review, practice, checkpoint or session, or logged study time, on an average day.",
    label: "Daily active learners",
  },
  weekly: {
    description: "Learners active at least once in the past 7 days, on an average day.",
    label: "Weekly active learners",
  },
} as const satisfies Record<Rhythm, { description: string; label: string }>;

export async function LearningMetrics({
  statsPeriod,
  view,
}: {
  statsPeriod: StatsPeriod;
  view: LearningAnalysisView;
}) {
  "use cache: private";

  if (view.id === "weekly-active-learners") {
    return <ActiveLearnerRhythmAnalysis rhythm="weekly" statsPeriod={statsPeriod} />;
  }

  if (view.id === "days-studied") {
    return <DaysStudiedAnalysis statsPeriod={statsPeriod} />;
  }

  if (view.id === "retention") {
    return <RetentionAnalysis statsPeriod={statsPeriod} />;
  }

  if (view.id === "mastery-growth") {
    return <MasteryAnalysis statsPeriod={statsPeriod} />;
  }

  return <ActiveLearnerRhythmAnalysis rhythm="daily" statsPeriod={statsPeriod} />;
}

async function ActiveLearnerRhythmAnalysis({
  rhythm,
  statsPeriod,
}: {
  rhythm: Rhythm;
  statsPeriod: StatsPeriod;
}) {
  const { chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentAverages, previousAverages, trend] = await Promise.all([
    getActiveLearnerAverages(current.start, current.end, statsPeriod.timeZone),
    getActiveLearnerAverages(previous.start, previous.end, statsPeriod.timeZone),
    getActiveLearnerRhythmTrend(current.start, current.end, chartPeriod, statsPeriod.timeZone),
  ]);

  const dataPoints = buildMetricTrend({
    emptyValue: 0,
    points: trend.map((row) => ({ count: row[rhythm] ?? 0, date: row.date })),
    statsPeriod,
  });

  const value = currentAverages[rhythm];

  return (
    <AdminAnalysisTrend
      comparison={{ comparisonLabel, current: value, previous: previousAverages[rhythm] }}
      description={RHYTHM_COPY[rhythm].description}
      value={formatChartValue({ format: "number", value })}
    >
      <AdminMetricTrendChart
        dataPoints={dataPoints}
        label={RHYTHM_COPY[rhythm].label}
        valueFormat="number"
      />
    </AdminAnalysisTrend>
  );
}

async function DaysStudiedAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const { chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentRows, previousRows] = await Promise.all([
    getDaysStudiedTrend(current.start, current.end, chartPeriod),
    getDaysStudiedTrend(previous.start, previous.end, chartPeriod),
  ]);

  const days = sumRows({ rows: currentRows, value: (row) => row.days });

  const dataPoints = buildMetricTrend({
    emptyValue: 0,
    points: currentRows.map((row) => ({ count: row.days, date: row.date })),
    statsPeriod,
  });

  return (
    <AdminAnalysisTrend
      comparison={{
        comparisonLabel,
        current: days,
        previous: sumRows({ rows: previousRows, value: (row) => row.days }),
      }}
      description="Every learner's days with at least one finished activity, added up. A day counts once, whatever they finished, by the learner's local date."
      value={formatChartValue({ format: "number", value: days })}
    >
      <AdminMetricTrendChart dataPoints={dataPoints} label="Days studied" valueFormat="number" />
    </AdminAnalysisTrend>
  );
}
