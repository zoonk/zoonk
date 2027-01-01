import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LawFour, type SeenLaw } from "./law-four";
import { LawHead } from "./law-head";
import { LawLessons } from "./law-lessons";
import { type WayTaught } from "./no-course";

/** A law as a course: its picture and name, its lessons, and the law itself at the side. */
export function LawBody({
  children,
  company,
  picture,
  taught,
  title,
  trainingId,
  ...law
}: SeenLaw & {
  /** What a person has to settle about it first. */
  children?: React.ReactNode;
  company: string;
  picture: LessonIcon | null;
  taught: WayTaught;
  title: string;
  /** On the company's list. */
  trainingId?: string;
}) {
  const { card, course, rules } = law;

  return (
    <div className={SIDE_COLUMN_CLASS}>
      <div className="flex min-w-0 flex-col gap-9">
        <LawHead card={card} picture={picture} rules={rules} taught={taught} title={title} />
        {children}
        {course && (
          <LawLessons
            cardId={card.id}
            company={company}
            course={course}
            picture={picture}
            trainingId={trainingId}
          />
        )}
      </div>
      <LawFour {...law} />
    </div>
  );
}
