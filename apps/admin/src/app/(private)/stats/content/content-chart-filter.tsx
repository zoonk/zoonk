"use client";

import { type DailyContentRow } from "@/data/stats/_utils/content-created";
import { Button } from "@zoonk/ui/components/button";
import { useMemo, useState } from "react";
import { AdminAnalysisTrend } from "../_components/admin-analysis-trend";
import { AdminMetricTrendChart } from "../_components/admin-metric-trend-chart";
import { buildMetricTrend } from "../_utils/metric-trend";
import { type StatsPeriod } from "../_utils/stats-period";

type ContentFilterValue = "all" | "chapters" | "courses" | "lessons" | "steps";

const FILTERS: { label: string; value: ContentFilterValue }[] = [
  { label: "All", value: "all" },
  { label: "Courses", value: "courses" },
  { label: "Chapters", value: "chapters" },
  { label: "Lessons", value: "lessons" },
  { label: "Steps", value: "steps" },
];

function getCountForFilter({
  filter,
  row,
}: {
  filter: ContentFilterValue;
  row: DailyContentRow;
}): number {
  if (filter === "all") {
    return row.courses + row.chapters + row.lessons + row.steps;
  }

  return row[filter];
}

function getFilteredTotal({
  content,
  filter,
}: {
  content: DailyContentRow[];
  filter: ContentFilterValue;
}): number {
  return content.reduce((total, row) => total + getCountForFilter({ filter, row }), 0);
}

export function ContentChart({
  currentContent,
  previousContent,
  statsPeriod,
}: {
  currentContent: DailyContentRow[];
  previousContent: DailyContentRow[];
  statsPeriod: StatsPeriod;
}) {
  const [filter, setFilter] = useState<ContentFilterValue>("all");

  const analysis = useMemo(() => {
    const points = currentContent.map((row) => ({
      count: getCountForFilter({ filter, row }),
      date: row.date,
    }));

    return {
      current: getFilteredTotal({ content: currentContent, filter }),
      dataPoints: buildMetricTrend({ emptyValue: 0, points, statsPeriod }),
      previous: getFilteredTotal({ content: previousContent, filter }),
    };
  }, [currentContent, filter, previousContent, statsPeriod]);

  return (
    <AdminAnalysisTrend
      comparison={{
        comparisonLabel: statsPeriod.comparisonLabel,
        current: analysis.current,
        previous: analysis.previous,
      }}
      description="Courses and completed chapters and lessons, plus steps created during the selected period."
      value={analysis.current.toLocaleString("en")}
    >
      <nav aria-label="Content type filter" className="flex flex-wrap gap-1">
        {FILTERS.map((item) => (
          <Button
            key={item.value}
            onClick={() => setFilter(item.value)}
            size="sm"
            variant={filter === item.value ? "default" : "ghost"}
          >
            {item.label}
          </Button>
        ))}
      </nav>

      <AdminMetricTrendChart
        dataPoints={analysis.dataPoints}
        label="Content creation"
        valueFormat="number"
      />
    </AdminAnalysisTrend>
  );
}
