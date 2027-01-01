import "server-only";
import { type getClasses } from "@zoonk/core/schools/classes/get-classes";
import { readName } from "@zoonk/core/schools/places/read-name";
import { nameSome } from "../today/name-some";
import { type GradeOfClasses } from "./school-classes";

type Listed = Extract<Awaited<ReturnType<typeof getClasses>>, { data: unknown }>["data"];

/** Classes under their grade, from the first one on. */
export function nameGrades({
  classes,
  data: { grades, languages },
  language,
  nobody,
}: {
  classes: Listed["classes"];
  data: Listed;
  language: string;
  /** What a class with no teacher says. One with no subject yet has nothing for anybody to teach. */
  nobody: string;
}): GradeOfClasses[] {
  const orderOf = (gradeKeys: readonly string[]) =>
    grades.findIndex(({ key }) => gradeKeys.includes(key));

  return [...Map.groupBy(classes, ({ gradeKeys }) => gradeKeys.join(" ")).values()]
    .toSorted((a, b) => orderOf(a[0]?.gradeKeys ?? []) - orderOf(b[0]?.gradeKeys ?? []))
    .map((inGrade) => {
      const gradeKeys = inGrade[0]?.gradeKeys ?? [];

      return {
        classes: inGrade.map(({ id, name, subjects, teachers }) => ({
          id,
          name,
          teachers: nameSome(teachers) || (subjects.length > 0 ? nobody : ""),
        })),
        key: gradeKeys.join(" "),
        // A university has one, which tells no class from another.
        name: (grades.length > 1 ? grades : [])
          .filter(({ key }) => gradeKeys.includes(key))
          .map(({ name }) => readName({ language, languages, name }))
          .join(" · "),
      };
    });
}
