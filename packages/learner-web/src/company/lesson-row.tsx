"use client";

import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { cn } from "@zoonk/ui/lib/utils";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { CoursePicture, PROFILE_CARD_LINK_CLASS } from "./course-card";
import { useFinishedLessons } from "./finished-lessons";
import { getCourseHref, getZoonkCourseHref } from "./lesson-href";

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
  title,
}: {
  children: React.ReactNode;
  facts: readonly (string | false | null | undefined)[];
  hasPhotos: boolean;
  href: React.ComponentProps<typeof Link>["href"];
  isFinished?: boolean;
  language?: string;
  title: string;
}) {
  const line = facts.filter(Boolean).join(" · ");

  return (
    <Link
      className={cn(
        PROFILE_CARD_LINK_CLASS,
        "text-base leading-snug lg:text-lg lg:leading-snug",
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
}: {
  course: CompanyCourse;
  group?: string;
  hasPhotos: boolean;
  home: string;
}) {
  const { cover, language, lessons, title } = course;
  const t = useExtracted();
  const userLanguage = useAppLocale();
  const finished = useFinishedLessons();

  return (
    <TitleRow
      facts={[
        group,
        lessons.length > 1 &&
          t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length }),
        language !== userLanguage && getLanguageName({ targetLanguage: language, userLanguage }),
      ]}
      hasPhotos={hasPhotos}
      href={getCourseHref({ course, home })}
      isFinished={lessons.every(({ id }) => finished.has(id))}
      language={language}
      title={title}
    >
      <LessonCoverPicture
        className={hasPhotos ? cn(PHOTO_CLASS, "bg-muted/60") : "size-6"}
        cover={cover}
        iconClassName={hasPhotos ? "size-6" : undefined}
        width={PHOTO_WIDTH}
      />
    </TitleRow>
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
