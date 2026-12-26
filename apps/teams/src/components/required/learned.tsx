import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import { ChangeCourse } from "./change-course";
import { LawLines } from "./law-lines";
import { NoCourseNote } from "./no-course";
import { type Requirement } from "./part-words";

/** A company's own copy is as long as the company makes it. */
export function isTaughtHere({ isOwnCourse, taught }: Requirement): boolean {
  return taught === "here" || isOwnCourse;
}

/** What the law asks people to learn, with our lessons on it. */
export function Learned({
  card,
  company,
  lessons,
  required,
  runs,
}: {
  card: LawCard;
  company: string;
  lessons: readonly OurLesson[] | null;
  required: Requirement;
  runs: boolean;
}) {
  const { askIds, id, isOwnCourse, isReady, takesClass, taught, untaughtIds } = required;

  const isHere = isTaughtHere(required);
  const canChange = runs && isHere && isReady;

  return (
    <>
      <LawLines
        action={
          canChange && <ChangeCourse company={company} isOwnCourse={isOwnCourse} trainingId={id} />
        }
        askIds={askIds}
        card={card}
        company={company}
        isTaughtHere={isHere}
        lessons={lessons}
        place={required.rules?.place}
        recordFor={takesClass && isHere ? id : undefined}
        untaughtIds={isOwnCourse ? untaughtIds : undefined}
      />
      {!isHere && <NoCourseNote taught={taught} />}
    </>
  );
}
