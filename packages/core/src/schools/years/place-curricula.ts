import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type SchoolsDb } from "../access/in-schools";
import { listFrameworks } from "../curricula/shared-curricula";
import { type YearRules } from "../places/year-schema";
import { chooseCurricula, listFollowed } from "../settings/curriculum-choice";

/**
 * A place with no file of its own still follows its official curricula, once they're loaded, or its
 * country's where it has none: each subject takes the one that says most about it in that grade.
 */
export async function followPlaceCurricula(db: SchoolsDb, rules: YearRules): Promise<YearRules> {
  if (rules.curricula.length > 0) {
    return rules;
  }

  const [country = rules.place] = rules.place.split("-", 1);

  const frameworks = await listFrameworks(db, {
    place: { in: [country, rules.place] },
    schoolId: SHARED_LIBRARY,
  });

  const chosen = listFollowed(rules).map((row) => {
    const [best] = frameworks
      .flatMap(({ counts, place, publisherId }) =>
        counts
          .filter(({ grade, subject }) => grade === row.grade && subject === row.subject)
          .map(({ items }) => ({ isLocal: place === rules.place, items, publisherId })),
      )
      .toSorted((a, b) => Number(b.isLocal) - Number(a.isLocal) || b.items - a.items);

    return { ...row, curriculum: best?.publisherId ?? null };
  });

  return { ...rules, curricula: chooseCurricula({ chosen, rules }) };
}
