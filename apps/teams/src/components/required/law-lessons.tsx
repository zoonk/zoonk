import { LESSONS_ACROSS } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { type LawCourse } from "@/lib/law-course-contract";
import { getLawLessonPath } from "@/lib/required-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { useExtracted } from "next-intl";

/** One row on a phone, which scrolls sideways, so the law itself stays near them. */
const ROW_CLASS =
  "max-sm:-mx-(--page-gutter,0px) max-sm:flex max-sm:scrollbar-none max-sm:overflow-x-auto max-sm:px-(--page-gutter,0px) max-sm:*:w-[42%] max-sm:*:shrink-0";

/** A law's course by its lessons. One that's written opens to try, and the others wait as the law's own drawing. */
export function LawLessons({
  cardId,
  company,
  course: { course, lessons },
  picture: lawPicture,
}: {
  cardId: string;
  company: string;
  course: LawCourse;
  /** The law's own, for a lesson that has none yet. */
  picture: LessonIcon | null;
}) {
  const t = useExtracted();
  const unwritten = course === "writing" ? "making" : "waiting";

  return (
    <LessonsSection>
      <PictureCards
        className={ROW_CLASS}
        most={LESSONS_ACROSS}
        // So a keyboard scrolls the row while none of them opens.
        tabIndex={lessons.some(({ isWritten }) => isWritten) ? undefined : 0}
      >
        {lessons.map(({ isWritten, picture, title }, index) => (
          <PictureCard
            key={title}
            open={
              isWritten
                ? { href: getLawLessonPath({ cardId, company, place: index + 1 }) }
                : undefined
            }
            picture={picture ?? lawPicture}
            state={isWritten ? "ready" : unwritten}
            title={title}
          />
        ))}
      </PictureCards>
      {(course === "waiting" || course === "writing") && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </LessonsSection>
  );
}
