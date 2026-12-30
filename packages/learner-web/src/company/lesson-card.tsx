"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { cn } from "@zoonk/ui/lib/utils";
import {
  COURSE_CARD_CLASS,
  COURSE_PICTURE_CLASS,
} from "@zoonk/ui/patterns/company-page/company-page";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { PROFILE_CARD_LINK_CLASS } from "./course-card";
import { useFinishedLessons } from "./finished-lessons";
import { getCourseHref } from "./lesson-href";

const CARD_WIDTHS = { computer: 352, phone: 112 };
const LEAD_WIDTHS = { computer: 640, phone: "screen" } as const;

type CardProps = {
  course: CompanyCourse;
  /** Its product, where the list around it doesn't say. */
  group?: string;
  home: string;
  isMain?: boolean;
};

/** Read by screen readers for the check on a lesson, and on a whole series, finished on this device. */
export function FinishedMark({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <span className={className}>
      <DoneMark className="size-5" />
      <span className="sr-only">{t("Finished")}</span>
    </span>
  );
}

function useFacts({ course: { language, lessons, minutes }, group }: CardProps): string[] {
  const t = useExtracted();
  const userLanguage = useAppLocale();

  return [
    group,
    lessons.length > 1 &&
      t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.length }),
    t("{count} min", { count: String(minutes) }),
    language !== userLanguage && getLanguageName({ targetLanguage: language, userLanguage }),
  ].filter((fact) => typeof fact === "string");
}

/** What it's called, how long it takes, and a check once this device finished it. */
function CardWords({ titleClassName, ...card }: CardProps & { titleClassName: string }) {
  const { language, lessons, title } = card.course;
  const facts = useFacts(card);
  const finished = useFinishedLessons();

  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className={cn(
            "text-pretty wrap-anywhere decoration-1 underline-offset-4 group-hover:underline",
            titleClassName,
          )}
          lang={language}
        >
          {title}
        </span>
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          {facts.join(" · ")}
        </span>
      </span>
      {lessons.every(({ id }) => finished.has(id)) && (
        <FinishedMark className="flex h-lh shrink-0 items-center" />
      )}
    </span>
  );
}

/** The page's first lesson, its product large: the one thing a visitor sees before reading. */
export function LeadLessonCard(card: CardProps) {
  const { course, home, isMain } = card;

  return (
    <Link
      className={cn(
        PROFILE_CARD_LINK_CLASS,
        "flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-10",
      )}
      href={getCourseHref({ course, home })}
    >
      {course.cover && <StillPicture isMain={isMain} picture={course.cover} widths={LEAD_WIDTHS} />}
      <CardWords {...card} titleClassName="text-section lg:text-title" />
    </Link>
  );
}

/** A lesson in a list: beside its picture on a phone, under it on a computer. */
export function LessonCard(card: CardProps) {
  const { course, home, isMain } = card;

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, COURSE_CARD_CLASS)}
      href={getCourseHref({ course, home })}
    >
      {course.cover && (
        <StillPicture
          className={COURSE_PICTURE_CLASS}
          isMain={isMain}
          picture={course.cover}
          widths={CARD_WIDTHS}
        />
      )}
      <CardWords
        {...card}
        titleClassName="text-reading leading-snug font-semibold tracking-tight"
      />
    </Link>
  );
}
