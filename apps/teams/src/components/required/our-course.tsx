import { type SeenTraining } from "@/components/courses/course-draft";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLessons } from "./law-lessons";
import { LawLines } from "./law-lines";
import { NoCourseNote } from "./no-course";

/**
 * A law's course as we wrote it, for whoever writes the company's courses: what the law asks, and our lessons to
 * read. Who has it, and what the company says of its own, are on its page in Required, for whoever runs it.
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
        <LawLines
          asks={card.asks.filter(({ by, id }) => askIds.includes(id) && by !== "company")}
          card={card}
          isTaughtHere={isTaughtHere}
          readsAt={lessons ? company : undefined}
        />
        {lessons && <LawLessons cardId={cardId} company={company} lessons={lessons} />}
        <NoCourseNote card={card} taught={taught} />
      </LawColumns>
    )
  );
}
