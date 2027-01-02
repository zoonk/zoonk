import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { getLawLessonPath } from "@/lib/required-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type OurCourse } from "@zoonk/core/teams/required/read-our-course";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { Spinner } from "@zoonk/ui/components/spinner";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** One row on a phone, which scrolls sideways, so the law itself stays near them. */
const PHONE_ROW_CLASS =
  "max-sm:-mx-(--page-gutter,0px) max-sm:flex max-sm:w-auto max-sm:scrollbar-none max-sm:overflow-x-auto max-sm:px-(--page-gutter,0px) max-sm:*:w-[42%] max-sm:*:shrink-0";

/** To the page's own edge, as its lists reach. */
const TO_THE_EDGE: CSSPropertiesWithVariables = { "--scroll-inset": "var(--page-gutter, 0px)" };

type Given = {
  /** The page of the training it's on, after the company's address. Left out on the law's own. */
  back?: string;
  cardId: string;
  company: string;
  course: OurCourse;
  /** The company waits for what isn't there, so each lesson says whether it is. */
  isGiven?: boolean;
  /** The law's own, for a lesson whose picture isn't in the library. */
  picture: LessonIcon | null;
};

/** In a lesson's corner until it's there, over nothing else, so the card stays as it is once it is. */
function ComingMark({
  lesson: { hasFailed, isWritten },
}: {
  lesson: OurCourse["lessons"][number];
}) {
  const t = useExtracted();

  if (hasFailed) {
    return (
      <CircleAlertIcon aria-label={t("Couldn’t be written")} className="text-warning size-4" />
    );
  }

  return (
    !isWritten && <Spinner aria-label={t("Getting ready…")} className="text-muted-foreground" />
  );
}

function Lessons({
  back,
  cardId,
  company,
  course: { lessons },
  isGiven = false,
  picture: lawPicture,
}: Given) {
  return lessons.map((lesson, index) => (
    <PictureCard
      key={lesson.title}
      mark={isGiven && !lesson.isWritten && <ComingMark lesson={lesson} />}
      open={
        lesson.id
          ? { href: getLawLessonPath({ back, cardId, company, place: index + 1 }) }
          : undefined
      }
      picture={lesson.picture ?? lawPicture}
      state={lesson.picture || lesson.id ? "ready" : "waiting"}
      title={lesson.title}
    />
  ));
}

/** A law's course by its lessons, in color from the start: they're there to give. Once all of them are written each opens to try. */
export function LawLessons({
  isRow = false,
  ...given
}: Given & {
  /** One line at any width, under what the page is about. */
  isRow?: boolean;
}) {
  const t = useExtracted();
  const { isGoing, lessons } = given.course;

  // So a keyboard scrolls the row while none of them opens.
  const tabIndex = lessons.some(({ id }) => id !== null) ? undefined : 0;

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
      {given.isGiven && isGoing && (
        <>
          <p className="sr-only" role="status">
            {t("Getting ready…")}
          </p>
          <RefreshUntilReady again={t("Check again")} />
        </>
      )}
    </LessonsSection>
  );
}
