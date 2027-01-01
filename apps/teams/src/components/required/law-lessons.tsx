"use client";

import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { type LawCourse } from "@/lib/law-course-contract";
import { getLawLessonPath } from "@/lib/required-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { Spinner } from "@zoonk/ui/components/spinner";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { useExtracted } from "next-intl";

/** One row on a phone, which scrolls sideways, so the law itself stays near them. */
const PHONE_ROW_CLASS =
  "max-sm:-mx-(--page-gutter,0px) max-sm:flex max-sm:scrollbar-none max-sm:overflow-x-auto max-sm:px-(--page-gutter,0px) max-sm:*:w-[42%] max-sm:*:shrink-0";

/** To the page's own edge, as its lists reach. */
const TO_THE_EDGE: CSSPropertiesWithVariables = { "--scroll-inset": "var(--page-gutter, 0px)" };

type Given = {
  cardId: string;
  company: string;
  course: LawCourse;
  /** The law's own, for a lesson whose picture isn't in the library. */
  picture: LessonIcon | null;
};

function Lessons({ cardId, company, course: { course, lessons }, picture: lawPicture }: Given) {
  const t = useExtracted();

  return lessons.map(({ isWritten, picture, title }, index) => (
    <PictureCard
      key={title}
      mark={
        !isWritten &&
        course === "writing" && (
          <Spinner aria-label={t("Getting ready…")} className="text-muted-foreground" />
        )
      }
      open={
        isWritten ? { href: getLawLessonPath({ cardId, company, place: index + 1 }) } : undefined
      }
      picture={picture ?? lawPicture}
      state={picture || isWritten ? "ready" : "waiting"}
      title={title}
    />
  ));
}

/** A law's course by its lessons, in color from the start: they're there to give. One that's written opens to try. */
export function LawLessons({
  isRow = false,
  ...given
}: Given & {
  /** One line at any width, under what the page is about. */
  isRow?: boolean;
}) {
  const t = useExtracted();
  const { course, lessons } = given.course;

  // So a keyboard scrolls the row while none of them opens.
  const tabIndex = lessons.some(({ isWritten }) => isWritten) ? undefined : 0;

  return (
    <LessonsSection>
      {isRow ? (
        <HorizontalScroll
          labels={{ left: t("Scroll left"), right: t("Scroll right") }}
          style={TO_THE_EDGE}
        >
          <PictureCards
            className="flex w-max px-(--scroll-inset) *:w-40 sm:*:w-44"
            tabIndex={tabIndex}
          >
            <Lessons {...given} />
          </PictureCards>
        </HorizontalScroll>
      ) : (
        <PictureCards className={PHONE_ROW_CLASS} most={LESSONS_ACROSS} tabIndex={tabIndex}>
          <Lessons {...given} />
        </PictureCards>
      )}
      {(course === "waiting" || course === "writing") && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </LessonsSection>
  );
}
