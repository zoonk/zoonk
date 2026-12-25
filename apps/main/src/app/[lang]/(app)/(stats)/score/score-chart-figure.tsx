"use client";

import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { formatMetricPercent } from "@zoonk/utils/number";
import { useExtracted, useFormatter } from "next-intl";
import { type SerializedScoreDataPoint } from "./score-chart";

/** Recharts measures the chart from this parent, which needs `min-w-0` to shrink in a flex row. */
export function ScoreChartFigure({
  children,
  dataPoints,
  performance,
}: {
  children: React.ReactNode;
  dataPoints: SerializedScoreDataPoint[];
  performance: ScorePerformance;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const formattedScore = formatMetricPercent({ format, value: performance.score });

  return (
    <figure aria-label={t("Weekly score trend")} className="w-full min-w-0">
      <figcaption className="sr-only">
        {t("{score} across {count, plural, one {# answer} other {# answers}}", {
          count: performance.totalAnswers,
          score: formattedScore,
        })}
        <ul>
          {dataPoints.map((dataPoint) => (
            <li key={dataPoint.date}>
              {t("{label}: {score} across {count, plural, one {# answer} other {# answers}}", {
                count: dataPoint.totalAnswers,
                label: dataPoint.label,
                score: formatMetricPercent({ format, value: dataPoint.score }),
              })}
            </li>
          ))}
        </ul>
      </figcaption>

      {children}
    </figure>
  );
}
