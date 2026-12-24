import { normalizeString } from "@zoonk/utils/string";
import { type GradeName, readGrades } from "../places/read-grades";
import { type PairDoubt } from "./list-contract";
import { readClassName, takeName } from "./read-class-name";
import { type SaidClass } from "./read-people";

/** What "Red" is beside grades 1 to 5: one class of them all, or one in each grade. */
export type NameMeaning = "byGrade" | "together";

/** One student's line, with what beside the class can tell which "Red" it is. */
export type StudentLine = SaidClass & { rollNumber: number | null; teacher: string };

function toName(text: string): string {
  return normalizeString(takeName(text).rest);
}

/** "Red" says no grade of its own. "6A" does, and "A" is the letter of a grade's class. */
function isShareable({ gradeText, text }: SaidClass, grades: GradeName[]): boolean {
  const alone = readClassName({ gradeText: "", grades, text });
  const beside = readClassName({ gradeText, grades, text });
  return alone?.gradeKeys.length === 0 && alone.key === beside?.key;
}

type Line = { gradeKey: string; line: StudentLine };

/** Two children never have one number in one class. */
function hasSameNumber(lines: readonly Line[]): boolean {
  const numbers = lines.flatMap(({ line }) => line.rollNumber ?? []);
  return new Set(numbers).size < numbers.length;
}

/** One teacher for them all is one class, and one of its own for each grade is as many classes. */
function readTeachers(lines: readonly Line[]): NameMeaning | null {
  const byGrade = Map.groupBy(lines, ({ gradeKey }) => gradeKey);

  const teachers = [...byGrade.values()].map(
    (same) => new Set(same.map(({ line }) => normalizeString(line.teacher)).filter(Boolean)),
  );

  if (teachers.some(({ size }) => size !== 1)) {
    return null;
  }

  const { size } = new Set(teachers.flatMap((names) => [...names]));

  if (size === 1) {
    return "together";
  }

  return size === teachers.length ? "byGrade" : null;
}

/**
 * How a name beside more than one grade is meant. The list may tell, or a class the school has already.
 * Otherwise somebody says it once, since a school names all its classes the same way.
 */
export function readSharedNames({
  answer,
  existing,
  grades,
  students,
}: {
  answer: NameMeaning | undefined;
  /** The grades of each class the school has, by the name a list would find it with. */
  existing: ReadonlyMap<string, readonly string[]>;
  grades: GradeName[];
  students: readonly StudentLine[];
}): { doubt: PairDoubt | null; isByGrade: (text: string) => boolean } {
  const lines = students
    .filter((line) => isShareable(line, grades))
    .map((line) => ({ gradeKeys: readGrades({ grades, typed: line.gradeText }) ?? [], line }));

  const shared = [...Map.groupBy(lines, ({ line }) => toName(line.text))].flatMap(
    ([name, same]) => {
      const own = same.flatMap(({ gradeKeys: [gradeKey, ...others], line }): Line[] =>
        gradeKey && others.length === 0 ? [{ gradeKey, line }] : [],
      );

      const gradeKeys = new Set(own.map(({ gradeKey }) => gradeKey));
      const isBoth = same.some((one) => one.gradeKeys.length > 1);

      return gradeKeys.size > 1 ? [{ gradeKeys: [...gradeKeys], isBoth, name, own }] : [];
    },
  );

  const tell = ({ gradeKeys, isBoth, name, own }: (typeof shared)[number]): NameMeaning | null => {
    if (isBoth || (existing.get(name)?.length ?? 0) > 1) {
      return "together";
    }

    const isHereByGrade = gradeKeys.some((key) => existing.has(`${key} ${name}`));
    return isHereByGrade || hasSameNumber(own) ? "byGrade" : readTeachers(own);
  };

  const told = new Map(shared.map((one) => [one.name, tell(one) ?? answer ?? null]));
  const unclear = shared.find(({ name }) => told.get(name) === null);
  const [first] = unclear?.own ?? [];

  return {
    doubt:
      unclear && first
        ? { gradeKeys: unclear.gradeKeys, name: takeName(first.line.text).rest }
        : null,
    isByGrade: (text) => told.get(toName(text)) === "byGrade",
  };
}
