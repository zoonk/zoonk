"use client";

import { CatalogBackToTop } from "@/components/catalog/catalog-back-to-top";
import { CourseMark } from "@/components/catalog/course-mark";
import { Link } from "@/i18n/navigation";
import { getTotalDuration } from "@/lib/public/total-duration";
import { type CourseWithOrg } from "@zoonk/core/courses/list-courses";
import { SubjectLabel, getSubject } from "@zoonk/learn/_components/subject-label";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { Button } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { useInfiniteList } from "@zoonk/ui/hooks/use-infinite-list";
import { type CourseCategory } from "@zoonk/utils/categories";
import { getFirstSentence } from "@zoonk/utils/string";
import { BriefcaseIcon, Loader2Icon, PencilLineIcon, RefreshCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { loadMoreCourses } from "./actions";
import {
  COURSE_CELL_CLASS,
  COURSE_GRID_CLASS,
  COURSE_GRID_FRAME_CLASS,
} from "./course-list-styles";

const MINUTES_PER_HOUR = 60;

/** The focus ring sits inside its edges, which the grid's frame clips. */
const COURSE_LINK_CLASS =
  "hover:bg-muted/60 focus-visible:ring-ring/50 relative flex h-full min-w-0 items-start gap-3.5 px-4 py-4 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset sm:px-2.5 lg:flex-col lg:gap-4 lg:py-5 motion-reduce:transition-none";

function useDurationLabel(totalMinutes: number) {
  const formatDuration = useFormatDuration();
  const duration = getTotalDuration(totalMinutes);

  if ("minutes" in duration) {
    return formatDuration(duration.minutes);
  }

  return `~${formatDuration(duration.hours * MINUTES_PER_HOUR)}`;
}

/**
 * A course written for people who work in its field says so, since another course for everyone can
 * share its title.
 */
function CourseMeta({ course }: { course: CourseWithOrg }) {
  const t = useExtracted();
  const duration = useDurationLabel(course.estimatedMinutes);
  const forProfessionals = course.audience === "practitioner";

  if (course.lessonCount === 0 && !forProfessionals) {
    return null;
  }

  return (
    <span className="text-muted-foreground mt-1.5 text-xs text-balance lg:mt-auto lg:pt-3">
      <FactSegments
        facts={[
          course.lessonCount > 0 && {
            content: (
              <span className="font-mono tabular-nums">
                {t("{count, plural, one {# lesson} other {# lessons}} · {duration}", {
                  count: course.lessonCount,
                  duration,
                })}
              </span>
            ),
            key: "size",
          },
        ]}
        lead={
          forProfessionals && (
            <span className="inline-flex items-center gap-1 align-middle">
              <BriefcaseIcon aria-hidden="true" className="size-3.5" />
              {t({
                description:
                  "Marks a course written for people who work in its field, such as doctors, beside another course with the same title for everyone.",
                message: "For professionals",
              })}
            </span>
          )
        }
      />
    </span>
  );
}

function CourseItem({
  category,
  course,
  subjectNames,
}: {
  category?: CourseCategory;
  course: CourseWithOrg;
  subjectNames: Readonly<Record<string, string>>;
}) {
  const locale = useAppLocale();
  const subject = getSubject(course.categories);
  const subjectName = subject === category ? null : subjectNames[subject];

  return (
    <li className={COURSE_CELL_CLASS}>
      <Link className={COURSE_LINK_CLASS} href={`/b/${course.organization.slug}/c/${course.slug}`}>
        <CourseMark course={course} locale={locale} />

        <span className="flex min-w-0 flex-1 flex-col self-stretch">
          {/* The row carries the title's type, so the chip's box is one of its lines (`h-lh`) and the chip centers on the first. */}
          <span className="text-reading flex items-start justify-between gap-3 leading-snug">
            <span className="min-w-0 font-semibold">{course.title}</span>

            {subjectName && (
              <span className="flex h-lh shrink-0 items-center lg:hidden">
                <SubjectLabel subject={subject}>{subjectName}</SubjectLabel>
              </span>
            )}
          </span>

          {course.promise && (
            <span className="text-muted-foreground text-compact mt-1 line-clamp-2 leading-snug">
              {getFirstSentence(course.promise, course.language)}
            </span>
          )}

          <CourseMeta course={course} />
        </span>

        {subjectName && (
          <SubjectLabel
            className="absolute top-7.25 right-2.5 hidden lg:inline-flex"
            subject={subject}
          >
            {subjectName}
          </SubjectLabel>
        )}
      </Link>
    </li>
  );
}

export function CourseListClient({
  category,
  initialCourses,
  language,
  limit,
  subjectNames,
}: {
  category?: CourseCategory;
  initialCourses: CourseWithOrg[];
  language: string;
  limit: number;
  subjectNames: Readonly<Record<string, string>>;
}) {
  const t = useExtracted();

  const {
    hasLoadError,
    items: courses,
    isLoading,
    retry,
    sentryRef,
  } = useInfiniteList<CourseWithOrg>({
    fetchMore: (cursor) => loadMoreCourses({ category, cursor: String(cursor), language }),
    getKey: (course) => course.id,
    initialItems: initialCourses,
    limit,
  });

  if (courses.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PencilLineIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{t("No courses here yet")}</EmptyTitle>
          <EmptyDescription>
            {t({
              description:
                "Under “No courses here yet” on a list of courses with nothing in it. “The box above” is the goal box at the top of the same page, where the visitor types what they want to learn and presses “Build my plan”.",
              message:
                "Write what you want to learn in the box above, and we'll build a plan for it.",
            })}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className={COURSE_GRID_FRAME_CLASS}>
        <ul aria-label={t("Courses")} className={COURSE_GRID_CLASS}>
          {courses.map((course) => (
            <CourseItem
              category={category}
              course={course}
              key={course.id}
              subjectNames={subjectNames}
            />
          ))}
        </ul>
      </div>

      <div className="flex justify-center py-4" ref={sentryRef}>
        {isLoading && (
          <Loader2Icon
            aria-label={t("Loading more courses…")}
            className="text-muted-foreground size-5 animate-spin"
          />
        )}

        {hasLoadError && !isLoading && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <p className="text-muted-foreground text-sm">
              {t("Something went wrong. Please try again.")}
            </p>
            <Button onClick={retry} size="sm" variant="outline">
              <RefreshCwIcon aria-hidden="true" />
              {t("Try again")}
            </Button>
          </div>
        )}
      </div>

      <CatalogBackToTop />
    </div>
  );
}
