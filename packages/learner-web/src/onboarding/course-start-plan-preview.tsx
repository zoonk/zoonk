"use client";

import { useExtracted } from "next-intl";

export type StartPlan = {
  chapterCount: number;
  lessonCount: number;
  shown: { id: string; title: string }[];
};

const PLAN_PREVIEW_ID = "course-start-plan";

export function PlanPreview({ plan: { chapterCount, lessonCount, shown } }: { plan: StartPlan }) {
  const t = useExtracted();
  const more = chapterCount - shown.length;

  return (
    <section aria-labelledby={PLAN_PREVIEW_ID} className="flex flex-col gap-1">
      <h2
        className="text-muted-foreground font-mono text-xs leading-5 tabular-nums"
        id={PLAN_PREVIEW_ID}
      >
        {t(
          "{chapters, plural, one {# chapter} other {# chapters}} · {lessons, plural, one {# lesson} other {# lessons}}",
          { chapters: chapterCount, lessons: lessonCount },
        )}
      </h2>

      <ol className="flex flex-col [&>li+li]:border-t">
        {shown.map((chapter, index) => (
          <li className="flex items-start gap-3 py-2.5 text-sm leading-6" key={chapter.id}>
            <span className="text-faint w-4 shrink-0 font-mono text-xs leading-6 tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0 font-medium">{chapter.title}</span>
          </li>
        ))}
      </ol>

      {more > 0 && (
        <p className="text-muted-foreground pl-7 text-sm">
          {t("{count, plural, one {and # more chapter} other {and # more chapters}}", {
            count: more,
          })}
        </p>
      )}
    </section>
  );
}
