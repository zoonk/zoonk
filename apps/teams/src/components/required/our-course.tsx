import { type SeenTraining } from "@/components/courses/seen-training";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LawBody } from "./law-body";

/** For whoever writes courses and doesn't run training, who can read a law's and give nobody one. */
export async function OurCourse({
  company,
  law: { askIds, cardId, rules, taught },
  training: { id, picture, title },
}: {
  company: string;
  law: NonNullable<SeenTraining["law"]>;
  training: Pick<SeenTraining, "id" | "picture" | "title">;
}) {
  const found = findLawCard(cardId);

  if (!found) {
    return null;
  }

  const course =
    taught === "here" ? await readOurCourse({ cardId, locale: await getAppLocale() }) : null;

  return (
    <LawBody
      back={`/courses/${id}`}
      askIds={askIds}
      card={readCardIn(found, rules.place)}
      company={company}
      course={course}
      picture={picture}
      rules={rules}
      taught={taught}
      title={title}
    />
  );
}
