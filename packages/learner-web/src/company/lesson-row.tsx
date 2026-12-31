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

const PICTURE_CLASS = "size-12";
const PICTURE_WIDTH = 48;

export function FinishedMark({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <span className={className}>
      <DoneMark className="size-5" />
      <span className="sr-only">{t("Finished")}</span>
    </span>
  );
}

/** What a company's page teaches, two in a line where the page has room for whole titles. */
export function TitleRows<Item extends { id: string }>({
  children,
  items,
}: {
  children: (item: Item) => React.ReactNode;
  items: readonly Item[];
}) {
  return (
    <div className="@container">
      <ul className="grid gap-x-12 gap-y-6 @3xl:grid-cols-2 @3xl:gap-y-7">
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}

/** People look for its title, so that leads, and the picture beside it stays small. */
function TitleRow({
  children: picture,
  facts,
  href,
  isFinished = false,
  language,
  title,
}: {
  children: React.ReactNode;
  facts: readonly (string | false | null | undefined)[];
  href: React.ComponentProps<typeof Link>["href"];
  isFinished?: boolean;
  language?: string;
  title: string;
}) {
  return (
    <Link className={cn(PROFILE_CARD_LINK_CLASS, "items-center gap-4 lg:gap-5")} href={href}>
      {picture}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className="text-base leading-snug font-semibold tracking-tight text-pretty wrap-anywhere decoration-1 underline-offset-4 group-hover:underline lg:text-lg lg:leading-snug"
          lang={language}
        >
          {title}
        </span>
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          {facts.filter(Boolean).join(" · ")}
        </span>
      </span>
      {isFinished && <FinishedMark className="flex shrink-0 items-center" />}
    </Link>
  );
}

export function LessonRow({
  course,
  group,
  home,
}: {
  course: CompanyCourse;
  group?: string;
  home: string;
}) {
  const { cover, language, lessons, minutes, title } = course;
  const t = useExtracted();
  const userLanguage = useAppLocale();
  const finished = useFinishedLessons();

  return (
    <TitleRow
      facts={[
        group,
        lessons.length > 1 &&
          t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length }),
        t("{count} min", { count: String(minutes) }),
        language !== userLanguage && getLanguageName({ targetLanguage: language, userLanguage }),
      ]}
      href={getCourseHref({ course, home })}
      isFinished={lessons.every(({ id }) => finished.has(id))}
      language={language}
      title={title}
    >
      <LessonCoverPicture className={PICTURE_CLASS} cover={cover} width={PICTURE_WIDTH} />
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
      href={getZoonkCourseHref({ home, slug })}
      title={title}
    >
      <CoursePicture
        className={cn(PICTURE_CLASS, "rounded-lg")}
        color={color}
        imageUrl={imageUrl}
      />
    </TitleRow>
  );
}
