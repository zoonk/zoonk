import { type YearRules } from "./year-schema";

/** A class's subjects as its place lists them. A course it took on its own comes after. */
export function orderSubjects<Row extends { subjectKey: string }>(
  rows: readonly Row[],
  { subjects }: Pick<YearRules, "subjects">,
): Row[] {
  const places = new Map(subjects.map(({ key }, index) => [key, index]));
  const placeOf = ({ subjectKey }: Row) => places.get(subjectKey) ?? subjects.length;
  return rows.toSorted((a, b) => placeOf(a) - placeOf(b));
}
