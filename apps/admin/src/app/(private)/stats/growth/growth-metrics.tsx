import { countSubscribersByPlan } from "@/data/stats/count-subscribers-by-plan";
import { getActivationRate } from "@/data/stats/get-activation-rate";
import { getActivationRateTrend } from "@/data/stats/get-activation-rate-trend";
import { getConversionRate } from "@/data/stats/get-conversion-rate";
import { getConversionRateTrend } from "@/data/stats/get-conversion-rate-trend";
import { getDailySignups } from "@/data/stats/get-daily-signups";
import { getNewSignups } from "@/data/stats/get-new-signups";
import { buildChartData } from "@zoonk/utils/chart";
import { AdminAnalysisTable } from "../_components/admin-analysis-table";
import { AdminAnalysisTrend } from "../_components/admin-analysis-trend";
import { AdminMetricTrendChart } from "../_components/admin-metric-trend-chart";
import { completeMetricTrend } from "../_utils/complete-metric-trend";
import { type GrowthAnalysisView } from "../_utils/stats-analysis";
import { type StatsPeriod } from "../_utils/stats-period";
import { SubscribersTable } from "./subscribers-table";

export async function GrowthMetrics({
  statsPeriod,
  view,
}: {
  statsPeriod: StatsPeriod;
  view: GrowthAnalysisView;
}) {
  "use cache: private";

  if (view.id === "subscribers-by-plan") {
    const subscribers = await countSubscribersByPlan();

    return (
      <AdminAnalysisTable description="Current active subscriptions grouped by each learner's latest plan.">
        <SubscribersTable data={subscribers} />
      </AdminAnalysisTable>
    );
  }

  if (view.id === "activation-rate") {
    return <ActivationRateAnalysis statsPeriod={statsPeriod} />;
  }

  if (view.id === "free-to-paid") {
    return <ConversionRateAnalysis statsPeriod={statsPeriod} />;
  }

  return <SignupAnalysis statsPeriod={statsPeriod} />;
}

async function SignupAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const { chartEnd, chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentValue, previousValue, dailySignups] = await Promise.all([
    getNewSignups(current.start, current.end, statsPeriod.timeZone),
    getNewSignups(previous.start, previous.end, statsPeriod.timeZone),
    getDailySignups(current.start, current.end, statsPeriod.timeZone),
  ]);

  const dataPoints = completeMetricTrend({
    dataPoints: buildChartData(dailySignups, chartPeriod, "en"),
    emptyValue: 0,
    end: chartEnd,
    period: chartPeriod,
    start: current.start,
  });

  return (
    <AdminAnalysisTrend
      comparison={{ comparisonLabel, current: currentValue, previous: previousValue }}
      description="User accounts created during the selected period."
      value={currentValue.toLocaleString()}
    >
      <AdminMetricTrendChart dataPoints={dataPoints} label="New signups" valueFormat="number" />
    </AdminAnalysisTrend>
  );
}

async function ActivationRateAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const { chartEnd, chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentValue, previousValue, trend] = await Promise.all([
    getActivationRate(current.start, current.end, statsPeriod.timeZone),
    getActivationRate(previous.start, previous.end, statsPeriod.timeZone),
    getActivationRateTrend(current.start, current.end, chartPeriod, statsPeriod.timeZone),
  ]);

  const dataPoints = completeMetricTrend({
    dataPoints: buildChartData(trend, chartPeriod, "en"),
    emptyValue: null,
    end: chartEnd,
    period: chartPeriod,
    start: current.start,
  });

  return (
    <AdminAnalysisTrend
      comparison={{ comparisonLabel, current: currentValue.rate, previous: previousValue.rate }}
      description={`${currentValue.activated.toLocaleString()} of ${currentValue.total.toLocaleString()} signups completed at least one lesson.`}
      value={`${currentValue.rate.toFixed(1)}%`}
    >
      <AdminMetricTrendChart
        dataPoints={dataPoints}
        label="Activation rate"
        valueFormat="percent"
      />
    </AdminAnalysisTrend>
  );
}

async function ConversionRateAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const { chartEnd, chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentValue, previousValue, trend] = await Promise.all([
    getConversionRate(current.start, chartEnd, statsPeriod.timeZone),
    getConversionRate(previous.start, previous.end, statsPeriod.timeZone),
    getConversionRateTrend(current.start, chartEnd, chartPeriod, statsPeriod.timeZone),
  ]);

  const dataPoints = completeMetricTrend({
    dataPoints: buildChartData(trend, chartPeriod, "en"),
    emptyValue: null,
    end: chartEnd,
    period: chartPeriod,
    start: current.start,
  });

  return (
    <AdminAnalysisTrend
      comparison={{ comparisonLabel, current: currentValue.rate, previous: previousValue.rate }}
      description={`${currentValue.paid.toLocaleString()} of ${currentValue.total.toLocaleString()} learners had paid access during the selected period.`}
      value={`${currentValue.rate.toFixed(1)}%`}
    >
      <AdminMetricTrendChart
        dataPoints={dataPoints}
        label="Free-to-paid conversion"
        valueFormat="percent"
      />
    </AdminAnalysisTrend>
  );
}
