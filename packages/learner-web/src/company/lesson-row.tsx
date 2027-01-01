"use client";

import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CompanyCourse, type CourseLesson } from "@zoonk/core/brands/lessons/company-course";
import { listCourseLessons } from "@zoonk/core/brands/lessons/course-lessons";
import { DaySegment } from "@zoonk/learn/_components/day-segments";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { METER_PARTS_CLASS } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { CoursePicture, PROFILE_CARD_LINK_CLASS } from "./course-card";
import { useFinishedLessons } from "./finished-lessons";
import { getCourseHref, getLessonHref, getZoonkCourseHref } from "./lesson-href";
import { type CoursePart, useCourseProgress } from "./use-course-progress";

const PHOTO_CLASS = "size-12 rounded-lg";
const PHOTO_WIDTH = 48;

export function FinishedMark({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <span className={className}>
      <DoneMark className="size-5" />
      <span className="sr-only">{t("Finished")}</span>
    </span>
  );
}

/**
 * People look for its title, so that leads. In a list with a photo, every row has a photo's room, so
 * the titles start on one edge.
 */
function TitleRow({
  children: picture,
  facts,
  hasPhotos,
  href,
  isFinished = false,
  language,
  line: said = null,
  title,
}: {
  children: React.ReactNode;
  facts: readonly (string | false | null | undefined)[];
  hasPhotos: boolean;
  href: React.ComponentProps<typeof Link>["href"];
  isFinished?: boolean;
  language?: string;
  /** What it says that a search was for. */
  line?: string | null;
  title: string;
}) {
  const line = facts.filter(Boolean).join(" · ");

  return (
    <Link
      className={cn(
        PROFILE_CARD_LINK_CLASS,
        "text-base leading-snug lg:text-xl lg:leading-snug",
        hasPhotos ? "items-center gap-4 lg:gap-5" : "hit-area relative items-start gap-3.5",
      )}
      href={href}
    >
      {hasPhotos ? picture : <span className="flex h-lh items-center">{picture}</span>}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className="font-medium tracking-tight text-pretty wrap-anywhere decoration-1 underline-offset-4 group-hover:underline"
          lang={language}
        >
          {title}
        </span>
        {said && (
          <span className="text-muted-foreground line-clamp-2 text-base leading-6" lang={language}>
            {said}
          </span>
        )}
        {line && (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">{line}</span>
        )}
      </span>
      {isFinished && <FinishedMark className="flex h-lh shrink-0 items-center" />}
    </Link>
  );
}

export function LessonRow({
  course,
  group,
  hasPhotos,
  home,
  lesson = null,
  line = null,
}: {
  course: CompanyCourse;
  group?: string;
  hasPhotos: boolean;
  home: string;
  /** One inside the course, which its row names. */
  lesson?: CourseLesson | null;
  /** What it says that a search was for, when its name doesn't. */
  line?: string | null;
}) {
  const { cover, language } = course;
  const lessons = lesson ? [lesson] : listCourseLessons(course);
  const t = useExtracted();
  const userLanguage = useAppLocale();
  const finished = useFinishedLessons();

  return (
    <TitleRow
      facts={[
        group,
        lesson && course.title,
        lessons.length > 1 &&
          t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length }),
        language !== userLanguage && getLanguageName({ targetLanguage: language, userLanguage }),
      ]}
      hasPhotos={hasPhotos}
      href={
        lesson
          ? getLessonHref({ courseSlug: course.slug, home, lessonSlug: lesson.slug })
          : getCourseHref({ course, home })
      }
      isFinished={lessons.every(({ id }) => finished.has(id))}
      language={language}
      line={line}
      title={lesson?.title ?? course.title}
    >
      <LessonCoverPicture
        className={hasPhotos ? cn(PHOTO_CLASS, "bg-muted") : "size-6"}
        cover={cover}
        iconClassName={hasPhotos ? "size-7" : undefined}
        width={PHOTO_WIDTH}
      />
    </TitleRow>
  );
}

/** How much there is to it. */
export function useCourseFacts(course: CompanyCourse): string {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return [
    t("{count, plural, one {# lesson} other {# lessons}}", {
      count: listCourseLessons(course).length,
    }),
    formatDuration(course.minutes),
  ].join(" · ");
}

/** A longer one is for the course's own page. */
const SHORT_NEED = 32;

/** A course's parts, each filled as far as someone is in it. It hides from assistive tech: the words beside it say the same. */
export function CourseMeter({
  className,
  parts,
}: {
  className?: string;
  parts: readonly CoursePart[];
}) {
  return (
    <span aria-hidden="true" className={cn(METER_PARTS_CLASS, className)}>
      {parts.map(({ id, share }) => (
        <DaySegment
          className="bg-foreground/15 contrast-more:bg-foreground/50"
          key={id}
          share={share}
          state="ahead"
        />
      ))}
    </span>
  );
}

/** A course is a bigger thing than a lesson, so its row says what someone has by the end of it. */
export function CompanyCourseRow({ course, home }: { course: CompanyCourse; home: string }) {
  const { cover, language, line, needs, title } = course;
  const facts = useCourseFacts(course);
  const { isStarted, next, parts } = useCourseProgress(course);
  // Someone tells by it whether the course is for them, such as "No code needed".
  const need = needs && needs.length <= SHORT_NEED ? needs : null;

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, "hit-area relative items-start gap-3.5")}
      href={getCourseHref({ course, home })}
    >
      <span className="flex h-7 items-center lg:h-8">
        <LessonCoverPicture className="size-6" cover={cover} width={PHOTO_WIDTH} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5" lang={language}>
        <span className="company-title text-lg leading-7 font-medium tracking-tight text-pretty wrap-anywhere decoration-1 underline-offset-4 group-hover:underline lg:text-2xl lg:leading-8">
          {title}
        </span>
        {line && (
          <span className="text-muted-foreground text-base leading-6 text-pretty">{line}</span>
        )}
        <span className="flex min-h-5 flex-wrap items-center gap-x-3 gap-y-1">
          {need && <span className="text-sm">{need}</span>}
          <span className="text-muted-foreground font-mono text-xs tabular-nums">{facts}</span>
          {isStarted && next && <CourseMeter className="w-28" parts={parts} />}
          {!next && <FinishedMark className="flex items-center" />}
        </span>
      </span>
    </Link>
  );
}

export function CourseRow({
  color,
  course: { imageUrl, lessonCount, slug, title },
  home,
}: {
  color: string | null;
  course: Pick<BrandCourse, "imageUrl" | "lessonCount" | "slug" | "title">;
  home: string;
}) {
  const t = useExtracted();

  return (
    <TitleRow
      facts={[
        lessonCount !== null &&
          t("{count, plural, one {# lesson} other {# lessons}}", { count: lessonCount }),
      ]}
      hasPhotos
      href={getZoonkCourseHref({ home, slug })}
      title={title}
    >
      <CoursePicture className={PHOTO_CLASS} color={color} imageUrl={imageUrl} />
    </TitleRow>
  );
}
