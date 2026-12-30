"use client";

import { type CompanyCourse, type LessonCover } from "@zoonk/core/brands/lessons/company-course";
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
import { PROFILE_CARD_LINK_CLASS, PROFILE_CARD_TITLE_CLASS } from "./course-card";
import { useFinishedLessons } from "./finished-lessons";
import { getCourseHref } from "./lesson-href";
import "./lesson-cards.css";

const PHONE_WIDTH = 112;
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
export function LeadLessonCard({
  isAlone,
  ...card
}: CardProps & {
  /** Nothing stands beside it on a computer. */
  isAlone: boolean;
}) {
  const { course, home, isMain } = card;

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, "flex-col gap-3", isAlone && "wide-card")}
      data-lead=""
      href={getCourseHref({ course, home })}
    >
      {course.cover && <StillPicture isMain={isMain} picture={course.cover} widths={LEAD_WIDTHS} />}
      <CardWords {...card} titleClassName="text-section lg:text-2xl lg:leading-8" />
    </Link>
  );
}

/** How wide a card's picture is on a computer, by how many share its row. */
const ROW_WIDTHS: Record<number, number> = { 1: 400, 2: 544, 3: 352, 4: 256 };
const LEAST_WIDTH = 256;

/** A lesson in a list: beside its picture on a phone, under it on a computer unless it's alone there. */
export function LessonCard({ inRow, ...card }: CardProps & { inRow: number }) {
  const { course, home } = card;
  const isAlone = inRow === 1;

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, COURSE_CARD_CLASS, isAlone && "wide-card")}
      href={getCourseHref({ course, home })}
    >
      {course.cover && (
        <StillPicture
          className={COURSE_PICTURE_CLASS}
          picture={course.cover}
          widths={{ computer: ROW_WIDTHS[inRow] ?? LEAST_WIDTH, phone: PHONE_WIDTH }}
        />
      )}
      <CardWords {...card} titleClassName={PROFILE_CARD_TITLE_CLASS} />
    </Link>
  );
}

/**
 * Beside the lead, whose picture is 3:2 in seven of twelve columns, the shape that makes one picture,
 * or two under each other, end level with it. Three are as tall as the lead with its words.
 */
const LEVEL_RATIOS: Record<number, number> = { 1: 1.0714, 2: 1.365 };

function BesidePicture({ count, cover }: { count: number; cover: LessonCover }) {
  const ratio = LEVEL_RATIOS[count];
  const picture = { picture: cover, widths: { computer: 432, phone: PHONE_WIDTH } };

  return ratio ? (
    <>
      <StillPicture {...picture} className={cn(COURSE_PICTURE_CLASS, "lg:hidden")} />
      <StillPicture {...picture} className="hidden lg:block" ratio={ratio} />
    </>
  ) : (
    <StillPicture {...picture} className={COURSE_PICTURE_CLASS} />
  );
}

/** One of the few beside the lead on a computer: under its picture when it's the only one, beside it otherwise. */
export function BesideLessonCard({ count, ...card }: CardProps & { count: number }) {
  const { course, home } = card;

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, COURSE_CARD_CLASS, count > 1 && "beside-card")}
      data-count={count}
      href={getCourseHref({ course, home })}
    >
      {course.cover && <BesidePicture count={count} cover={course.cover} />}
      <CardWords {...card} titleClassName={PROFILE_CARD_TITLE_CLASS} />
    </Link>
  );
}
