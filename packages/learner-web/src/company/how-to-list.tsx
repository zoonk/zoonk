import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { Link } from "../i18n/navigation";
import { COURSE_TITLE_CLASS, toCourseHref } from "./course-card";

/** A product's courses in the order someone needs them, so they're numbered instead of pictured. */
export function HowToList({
  className,
  courses,
  coursesPath,
}: {
  className?: string;
  courses: readonly BrandCourse[];
  /** Where this app keeps a company's courses, before each one's slug. */
  coursesPath: string;
}) {
  return (
    <ol className={cn("grid gap-x-10 gap-y-6", className)}>
      {courses.map((course, index) => (
        <li key={course.id}>
          <Link
            className="group focus-visible:ring-ring/50 press ring-offset-background flex items-baseline gap-4 rounded-md ring-offset-4 outline-none [--press-scale:0.99] focus-visible:ring-[3px]"
            href={toCourseHref({ course, coursesPath })}
          >
            <span className="text-muted-foreground w-4 shrink-0 text-end font-mono text-sm tabular-nums">
              {index + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span className={cn(COURSE_TITLE_CLASS, "text-base")}>{course.title}</span>
              <span className="text-muted-foreground text-sm">{course.line}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
