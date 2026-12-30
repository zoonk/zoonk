"use client";

import { type LessonNumbers } from "@zoonk/core/brands/numbers/get-lesson-numbers";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
} from "@zoonk/ui/components/chart-inspector";
import { useExtracted, useFormatter } from "next-intl";

/** Where a screen nobody got to still shows its place. */
const EMPTY_PERCENT = 2;

/** How many got to each screen of a lesson: where people leave is where the bars drop. */
export function LessonScreensChart({
  lesson: { opened, screens, title },
}: {
  lesson: Pick<LessonNumbers, "opened" | "screens" | "title">;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const most = Math.max(1, opened, ...screens.map(({ reached }) => reached));

  const details = screens.map(
    ({ reached }, index) =>
      [t("Screen {number}", { number: String(index + 1) }), format.number(reached)] as const,
  );

  return (
    <ChartInspector details={details}>
      <ChartInspectorPoints
        aria-label={t("How many got to each screen of “{title}”", { title })}
        className="flex h-20 items-end gap-1 sm:gap-1.5"
      >
        {screens.map(({ reached, stepId }, index) => (
          <ChartInspectorPoint
            className="group/screen flex h-full max-w-8 min-w-0 flex-1 items-end"
            index={index}
            key={stepId}
          >
            <span
              className="bg-success group-data-active/screen:bg-success/80 w-full rounded-sm"
              style={{ height: `${Math.max(EMPTY_PERCENT, (reached / most) * 100)}%` }}
            />
          </ChartInspectorPoint>
        ))}
      </ChartInspectorPoints>
      <ChartInspectorTooltip />
    </ChartInspector>
  );
}
