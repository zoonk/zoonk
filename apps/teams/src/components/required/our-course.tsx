import { type SeenTraining } from "@/components/courses/course-draft";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLines } from "./law-lines";
import { NoCourseNote, OpenQuestionNote } from "./no-course";

/**
 * Who has it, and what the company says of its own, are on its page in Required, for whoever runs
 * it.
 */
export async function OurCourse({
  company,
  law,
}: {
  company: string;
  law: NonNullable<SeenTraining["law"]>;
}) {
  const { askIds, cardId, taught, ...often } = law;
  const card = findLawCard(cardId);
  const isTaughtHere = taught === "here";

  const lessons = isTaughtHere
    ? await listOurLessons({ cardId, locale: await getAppLocale() })
    : null;

  return (
    card && (
      <LawColumns aside={<LawFacts card={card} {...often} />}>
        <OpenQuestionNote card={card} />
        <LawLines
          askIds={askIds}
          card={card}
          company={company}
          isTaughtHere={isTaughtHere}
          lessons={lessons}
        />
        <NoCourseNote card={card} taught={taught} />
      </LawColumns>
    )
  );
}
