"use client";

import { type LessonNumbers } from "@zoonk/core/brands/numbers/get-lesson-numbers";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import {
  ChartInspector,
  ChartInspectorPoint,
  ChartInspectorPoints,
  ChartInspectorTooltip,
} from "@zoonk/ui/components/chart-inspector";
import { useExtracted, useFormatter } from "next-intl";

/** Where a screen nobody got to still shows its place. */
const EMPTY_PERCENT = 2;

/** A bar for each screen, so where people leave is where the bars drop. */
function ScreensChart({ lesson: { opened, screens, title } }: { lesson: LessonNumbers }) {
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

function LessonNumbersRow({ lesson }: { lesson: LessonNumbers }) {
  const t = useExtracted();
  const { courseId, finished, language, opened, title, wentOn } = lesson;

  return (
    <li className="grid gap-x-12 gap-y-5 py-7 first:pt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end">
      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="text-base font-medium text-balance wrap-anywhere" lang={language}>
          <LearnLink className="soft-link" href={`/dashboard/courses/${courseId}`}>
            {title}
          </LearnLink>
        </h2>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <BigQuantity className="text-2xl">
            {t({
              description: "How many times people opened a lesson.",
              message: "{count, plural, other {# opened}}",
              values: { count: opened },
            })}
          </BigQuantity>
          <BigQuantity className="text-2xl">
            {t({
              description: "How many times people got to the end of a lesson.",
              message: "{count, plural, other {# finished}}",
              values: { count: finished },
            })}
          </BigQuantity>
          <BigQuantity className="text-2xl">
            {t({
              description:
                "How many times people pressed the button at a lesson's end, which opens the company's product.",
              message: "{count, plural, other {# went to your product}}",
              values: { count: wentOn },
            })}
          </BigQuantity>
        </div>
      </div>
      <ScreensChart lesson={lesson} />
    </li>
  );
}

/** How far people got in each lesson of the page in the last 30 days, the most opened first. */
export function LessonNumbersList({ lessons }: { lessons: LessonNumbers[] }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-6">
      <p className="text-muted-foreground text-sm">{t("Last 30 days")}</p>
      <ul className="divide-y">
        {lessons.map((lesson) => (
          <LessonNumbersRow key={lesson.lessonId} lesson={lesson} />
        ))}
      </ul>
    </section>
  );
}
