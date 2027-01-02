import { type Grade } from "../places/place-schema";
import { findGrade, listGradeNames } from "../places/read-grades";

/** "7B" as "7 B", so what the class adds to its grade is a word of its own. */
const LETTER_AFTER_NUMBER = /(?<=\d)(?=[a-z])/giu;

/**
 * The grade a class's name starts with: "7B", "3ª série A" and "Reception Oak". Null when it says none, as in
 * "Period 3". It only fills in a field somebody can change.
 */
export function guessGrade({
  grades,
  name,
}: {
  grades: readonly Pick<Grade, "key" | "name" | "short">[];
  name: string;
}): string | null {
  const known = listGradeNames([{ grades }]);
  const words = name.replaceAll(LETTER_AFTER_NUMBER, " ").split(/[\s-]+/u);

  return (
    words
      .map((_, dropped) => words.slice(0, words.length - dropped).join(" "))
      .flatMap((typed) => findGrade({ grades: known, typed }) ?? [])
      .at(0)?.key ?? null
  );
}
