"use client";

import { type LearningWeek } from "@zoonk/core/brands/numbers/get-brand-home";
import { PageSection } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
} from "@zoonk/ui/components/chart-inspector";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";

/** Where a week nobody finished anything still shows its place. */
const EMPTY_PERCENT = 2;

/** How many people finish a lesson, week by week, the last seven days filled. */
export function WeeklyFinishers({ weeks }: { weeks: LearningWeek[] }) {
  const t = useExtracted();
  const format = useFormatter();
  const current = weeks.at(-1)?.people ?? 0;
  const most = Math.max(1, ...weeks.map((week) => week.people));
  const lastWeek = t("Last 7 days");

  const toDay = (day: string) =>
    format.dateTime(new Date(day), { day: "numeric", month: "short", timeZone: "UTC" });

  const details = weeks.map(
    (week, index) =>
      [
        index === weeks.length - 1 ? lastWeek : t("Week of {day}", { day: toDay(week.startsOn) }),
        t("{people, plural, =0 {# people} one {# person} other {# people}}", {
          people: week.people,
        }),
      ] as const,
  );

  return (
    <PageSection className="gap-5">
      <div className="flex flex-col gap-1">
        <BigQuantity className="text-2xl">{format.number(current)}</BigQuantity>
        <h2 className="text-muted-foreground text-sm">
          {t(
            "{people, plural, =0 {people finished a lesson in the last 7 days} one {person finished a lesson in the last 7 days} other {people finished a lesson in the last 7 days}}",
            { people: current },
          )}
        </h2>
      </div>
      <ChartInspector defaultIndex={weeks.length - 1} details={details}>
        <ChartInspectorPoints
          aria-label={t("People who finished a lesson, by week")}
          className="flex h-24 items-end gap-2 sm:h-32 sm:gap-4"
        >
          {weeks.map((week, index) => (
            <ChartInspectorPoint
              className="group/week flex h-full min-w-0 flex-1 items-end"
              index={index}
              key={week.startsOn}
            >
              <span
                className={cn(
                  "w-full rounded-md",
                  index === weeks.length - 1
                    ? "bg-success"
                    : "bg-muted group-data-active/week:bg-surface-3",
                )}
                style={{ height: `${Math.max(EMPTY_PERCENT, (week.people / most) * 100)}%` }}
              />
            </ChartInspectorPoint>
          ))}
        </ChartInspectorPoints>
        <ChartInspectorTooltip />
      </ChartInspector>
      <span
        aria-hidden="true"
        className="text-muted-foreground -mt-2 flex justify-between font-mono text-xs"
      >
        <span>{weeks[0] && toDay(weeks[0].startsOn)}</span>
        <span>{lastWeek}</span>
      </span>
    </PageSection>
  );
}
