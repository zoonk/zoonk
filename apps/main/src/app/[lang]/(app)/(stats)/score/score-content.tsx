import { loadOptionalData } from "@/data/_utils/load-optional-data";
import { getAppLocale } from "@/i18n/locale";
import { getMenu } from "@/lib/menu";
import { getScoreHistory } from "@zoonk/core/progress/get-score-history";
import { getSession } from "@zoonk/core/users/get-session";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { ScoreChart, ScoreChartSkeleton } from "./score-chart";
import { ScoreStats, ScoreStatsSkeleton } from "./score-stats";

export async function ScoreContent() {
  const locale = await getAppLocale();

  const [history, session] = await Promise.all([
    loadOptionalData(() => getScoreHistory({ locale })),
    getSession(),
  ]);

  if (!(history && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={getMenu("score").url} />;
  }

  return (
    <ProgressContent>
      <ScoreStats performance={history} />
      <ScoreChart dataPoints={history.dataPoints} performance={history} />
    </ProgressContent>
  );
}

export function ScoreContentSkeleton() {
  return (
    <ProgressContent>
      <ScoreStatsSkeleton />
      <ScoreChartSkeleton />
    </ProgressContent>
  );
}
