import { type SeenTraining } from "@/components/courses/seen-training";
import { readLawCourse } from "@/lib/law-course";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LawBody } from "./law-body";
import { isOurs } from "./no-course";

/** For whoever writes courses and doesn't run training, who can read a law's and give nobody one. */
export async function OurCourse({
  company,
  law: { askIds, cardId, rules, taught },
  training: { picture, title },
}: {
  company: string;
  law: NonNullable<SeenTraining["law"]>;
  training: Pick<SeenTraining, "picture" | "title">;
}) {
  const found = findLawCard(cardId);

  if (!found) {
    return null;
  }

  const course = isOurs(taught) ? await readLawCourse(found, await getAppLocale()) : null;

  return (
    <LawBody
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
