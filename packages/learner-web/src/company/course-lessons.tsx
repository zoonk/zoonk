"use client";

import { type CompanyCourse, type CourseLesson } from "@zoonk/core/brands/lessons/company-course";
import { cn } from "@zoonk/ui/lib/utils";
import { Link } from "../i18n/navigation";
import { getLessonHref } from "./lesson-href";
import { FinishedMark } from "./lesson-row";
import { type CourseProgress } from "./use-course-progress";

/** Lessons of a course by their place in it: a tick for each finished one, and the one to go on with in bold. */
export function CourseLessons({
  course,
  home,
  lessons: shown,
  nextId,
  progress: { finished, lessons },
}: {
  course: Pick<CompanyCourse, "slug">;
  home: string;
  lessons: readonly CourseLesson[];
  /** The one to go on with, once someone started. */
  nextId: string | null;
  progress: CourseProgress;
}) {
  return (
    <ol className="flex flex-col">
      {shown.map(({ id, slug, title }) => {
        const isNext = id === nextId;

        return (
          <li key={id}>
            <Link
              aria-current={isNext ? "step" : undefined}
              className="press hover:bg-muted/60 focus-visible:ring-ring/50 -mx-3 flex min-h-11 items-center gap-4 rounded-lg px-3 py-2.5 text-base leading-6 outline-none [--press-scale:0.99] focus-visible:ring-3"
              href={getLessonHref({ courseSlug: course.slug, home, lessonSlug: slug })}
            >
              <span className="text-muted-foreground flex w-6 shrink-0 justify-end font-mono text-sm tabular-nums">
                {finished.has(id) ? (
                  <FinishedMark />
                ) : (
                  lessons.findIndex((lesson) => lesson.id === id) + 1
                )}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 text-pretty wrap-anywhere",
                  isNext && "font-semibold",
                )}
              >
                {title}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
