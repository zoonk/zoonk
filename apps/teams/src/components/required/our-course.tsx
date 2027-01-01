import { type SeenTraining } from "@/components/courses/seen-training";
import { LawLeavesOut } from "@/components/laws/law-leaves-out";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLines } from "./law-lines";
import { NoCourseNote } from "./no-course";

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
  const { askIds, cardId, rules, taught } = law;
  const found = findLawCard(cardId);
  const card = found && readCardIn(found, rules.place);
  const isTaughtHere = taught === "here";

  const ours = isTaughtHere ? await readOurCourse({ cardId, locale: await getAppLocale() }) : null;

  return (
    card && (
      <LawColumns
        aside={
          <LawFacts card={card} rules={rules}>
            <LawLeavesOut card={card} place={rules.place} />
          </LawFacts>
        }
      >
        <LawLines
          askIds={askIds}
          card={card}
          company={company}
          isTaughtHere={isTaughtHere}
          lessons={ours?.lessons ?? null}
          place={rules.place}
        />
        <NoCourseNote taught={taught} />
      </LawColumns>
    )
  );
}
