import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { type GradeName, listGradeNames, readGrades } from "../places/read-grades";
import {
  type GradeDoubt,
  type ListAnswers,
  type ListClass,
  type ListStudent,
  type PairDoubt,
} from "./list-contract";
import { readClassName, readShift, takeName } from "./read-class-name";
import { type PairMeaning, readPair } from "./read-pair";
import { type SaidClass } from "./read-people";

/** A class the school has, as a list would say it. */
export type ExistingClass = { gradeKeys: string[]; key: string };

type Reading = { doubt: PairDoubt | null; meaningOf: (text: string) => PairMeaning };

/**
 * What "6/7" is in this list. A column with their grades tells: only a class of both has children of the
 * second. So does another class: "6/1" is no two grades, and one school names them all the same way.
 */
function readPairs({
  answer,
  grades,
  said,
}: {
  answer: PairMeaning | undefined;
  grades: GradeName[];
  said: readonly SaidClass[];
}): Reading {
  const pairs = said.flatMap(({ gradeText, text }) => {
    const name = takeName(text).rest;
    const pair = readPair(name, grades);
    return pair ? [{ ...pair, name, own: readGrades({ grades, typed: gradeText }) ?? [] }] : [];
  });

  const byName = Map.groupBy(pairs, ({ name }) => normalizeString(name));

  const told = new Map(
    [...byName].flatMap(([name, same]): [string, PairMeaning][] => {
      const own = new Set(same.flatMap((one) => one.own));

      if (own.size === 0) {
        return [];
      }

      const [first] = same[0]?.gradeKeys ?? [];
      return [[name, [...own].some((grade) => grade !== first) ? "grades" : "section"]];
    }),
  );

  const isNumbered = pairs.some(({ canBeGrades }) => !canBeGrades);
  const usual = answer ?? (isNumbered ? "section" : null);
  const unclear = pairs.find(({ name }) => !told.has(normalizeString(name)));

  return {
    doubt: unclear && !usual ? { gradeKeys: unclear.gradeKeys, name: unclear.name } : null,
    meaningOf: (text) => {
      const name = takeName(text).rest;
      return told.get(normalizeString(name)) ?? usual ?? "section";
    },
  };
}

/** Every class a list names, and the grade it gives whoever it puts there. */
export function makeClassBook({
  answers,
  existing,
  place,
  said,
}: {
  answers: ListAnswers;
  existing: readonly ExistingClass[];
  place: Place;
  /** What every line says, before any is read. */
  said: readonly SaidClass[];
}) {
  const grades = listGradeNames(place.stages);
  const order = grades.map(({ key }) => key);
  const pairs = readPairs({ answer: answers.pairs, grades, said });
  const here = new Map(existing.map(({ gradeKeys, key }) => [key, gradeKeys]));
  const classes = new Map<string, ListClass>();

  const add = ({
    gradeText,
    shiftText,
    text,
  }: SaidClass): { grade: string | null; key: string } | null => {
    const read = readClassName({ gradeText, grades, pair: pairs.meaningOf(text), text });

    if (!read) {
      return null;
    }

    const known = classes.get(read.key);
    const column = gradeText ? (readGrades({ grades, typed: gradeText }) ?? []) : [];

    // "Oak" with children of grades 5 and 6 is one class of both, and so is one the school has already.
    const gradeKeys = new Set([
      ...(known?.gradeKeys ?? here.get(read.key) ?? []),
      ...read.gradeKeys,
      ...column,
    ]);

    classes.set(read.key, {
      gradeKeys:
        gradeKeys.size > 0
          ? order.filter((key) => gradeKeys.has(key))
          : order.filter((key) => answers.classes[read.key]?.includes(key)),
      key: read.key,
      name: known?.name ?? read.name,
      shift: known?.shift ?? read.shift ?? readShift(shiftText),
    });

    const [only, ...others] = column;
    return { grade: only && others.length === 0 ? only : null, key: read.key };
  };

  const { classForRest } = answers;

  return {
    add,
    classes,
    pairDoubt: pairs.doubt,
    rest: classForRest
      ? [{ gradeText: classForRest.gradeKeys.join(", "), shiftText: "", text: classForRest.name }]
      : [],
  };
}

/** Nobody gets the first of a class's grades because the list didn't say theirs. */
export function listGradeDoubts({
  classes,
  students,
}: {
  classes: ListClass[];
  students: ListStudent[];
}): GradeDoubt[] {
  return classes
    .filter(({ gradeKeys }) => gradeKeys.length > 1)
    .map(({ gradeKeys, key, name }) => ({
      gradeKeys,
      key,
      name,
      students: students
        .filter(({ grades }) => grades[key] === null)
        .map(({ familyName, givenName, rows: [row = ""] }) => ({
          name: [givenName, familyName].filter(Boolean).join(" "),
          row,
        })),
    }))
    .filter((doubt) => doubt.students.length > 0);
}
