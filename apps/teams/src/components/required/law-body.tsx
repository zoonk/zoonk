import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LawFour, type SeenLaw } from "./law-four";
import { LawHead } from "./law-head";
import { LawLessons } from "./law-lessons";
import { type WayTaught } from "./no-course";

/** A law as a course: its picture and name, its lessons, and the law itself at the side. */
export function LawBody({
  back,
  first,
  company,
  picture,
  taught,
  title,
  ...law
}: SeenLaw & {
  /** The page of the training it's on, when it's on the company's list. */
  back?: string;
  /** What comes before the law itself: which one is theirs. */
  first?: React.ReactNode;
  company: string;
  picture: LessonIcon | null;
  taught: WayTaught;
  title: string;
}) {
  const { card, course, rules } = law;

  return (
    <div className={SIDE_COLUMN_CLASS}>
      <div className="flex min-w-0 flex-col gap-9">
        {first}
        <LawHead card={card} picture={picture} rules={rules} taught={taught} title={title} />
        {course && (
          <LawLessons
            back={back}
            cardId={card.id}
            company={company}
            course={course}
            picture={picture}
          />
        )}
      </div>
      <LawFour {...law} />
    </div>
  );
}
