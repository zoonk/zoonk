import { type GradeName, findGrade, readGrades } from "../places/read-grades";

/** What "6/7" is in one school's list: two grades together, or a grade and the class's own number. */
export type PairMeaning = "grades" | "section";

const PAIR = /^(?:\p{L}{3,}\s+)?(?<first>\d{1,2}|k)\s*[-–/]\s*\d{1,2}$/iu;
const LETTER_AFTER = /^(?<head>.*\d\s*[º°ª]?)\s*[-–]?\s*(?<tail>\p{L})$/u;

/**
 * The two numbers of a class called "6/7", which only the school knows how to read. Null for a name that isn't
 * just that, and `canBeGrades` is false for "6/1", which says how this school numbers its classes.
 */
export function readPair(
  name: string,
  grades: GradeName[],
): { canBeGrades: boolean; gradeKeys: string[] } | null {
  const first = PAIR.exec(name)?.groups?.first;

  if (!first || !findGrade({ grades, typed: first })) {
    return null;
  }

  const gradeKeys = readGrades({ grades, typed: name }) ?? [];

  const [one = 0, other = 0] = gradeKeys.map((key) =>
    grades.findIndex((grade) => grade.key === key),
  );

  return { canBeGrades: other > one, gradeKeys };
}

/** "5/6 Oak" and "5º e 6º A" as their grades and what's left of the name. */
export function readMixed({
  grades,
  pair,
  text,
}: {
  grades: GradeName[];
  pair: PairMeaning;
  text: string;
}): { gradeKeys: string[]; section: string } | null {
  if (pair === "section" && PAIR.test(text)) {
    return null;
  }

  const lettered = LETTER_AFTER.exec(text)?.groups;
  const words = text.split(" ");

  const splits = [
    ...(lettered?.head && lettered.tail ? [[lettered.head, lettered.tail] as const] : []),
    ...words.map((_, index) => {
      const count = words.length - index;
      return [words.slice(0, count).join(" "), words.slice(count).join(" ")] as const;
    }),
  ];

  for (const [head, section] of splits) {
    const gradeKeys = readGrades({ grades, typed: head }) ?? [];

    if (gradeKeys.length > 1) {
      return { gradeKeys, section };
    }
  }

  return null;
}
