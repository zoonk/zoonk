import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { type GradeName, listGradeNames, readGrades } from "../places/read-grades";
import {
  type GradeDoubt,
  type ListAnswers,
  type ListClass,
  type ListStudent,
  type PairDoubt,
} from "./list-contract";
import { type ListClassName, readClassName, readShift, takeName } from "./read-class-name";
import { type PairMeaning, readPair } from "./read-pair";
import { type SaidClass } from "./read-people";
import { type StudentLine, readSharedNames } from "./read-shared-names";

/** A class the school has, as a list would say it. */
export type ExistingClass = {
  gradeKeys: string[];
  key: string;
  /** What it learns already, for a report with a class that mixes languages. */
  languages?: readonly string[];
};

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

/** "Red" of grade 1 is "1 Red", as "A" is "1A". */
function putInGrade({
  gradeKeys,
  grades,
  read,
}: {
  gradeKeys: string[];
  grades: GradeName[];
  read: ListClassName;
}): ListClassName {
  const grade = grades.find(({ key }) => key === gradeKeys[0]);

  return grade
    ? { ...read, key: `${grade.key} ${read.key}`, name: `${grade.short} ${read.name}` }
    : read;
}

/** Every class a list names, and the grade it gives whoever it puts there. */
export function makeClassBook({
  answers,
  existing,
  place,
  said,
  students,
}: {
  answers: ListAnswers;
  existing: readonly ExistingClass[];
  place: Place;
  /** What every line says, before any is read. */
  said: readonly SaidClass[];
  students: readonly StudentLine[];
}) {
  const grades = listGradeNames(place.stages);
  const order = grades.map(({ key }) => key);
  const pairs = readPairs({ answer: answers.pairs, grades, said });
  const here = new Map(existing.map(({ gradeKeys, key }) => [key, gradeKeys]));
  const names = readSharedNames({ answer: answers.names, existing: here, grades, students });
  const classes = new Map<string, ListClass>();

  /** The class of one line, with the grades its own column gives. */
  const readSaid = ({ gradeText: typed, text }: SaidClass) => {
    const isByGrade = names.isByGrade(text);
    // A child whose line leaves the grade out is in the "Red" somebody said they're in.
    const picked = isByGrade ? answers.classes[normalizeString(takeName(text).rest)] : undefined;
    const gradeText = typed || (picked?.length === 1 ? (picked[0] ?? "") : "");
    const written = gradeText ? (readGrades({ grades, typed: gradeText }) ?? []) : [];
    // At a university "Calculus 2" is a class's name, and every class is in the one grade there is.
    const column = isForGrownUps(place) ? order : written;
    const read = readClassName({ gradeText, grades, pair: pairs.meaningOf(text), text });

    return {
      column,
      isUnclear: isByGrade && column.length === 0,
      read: read && isByGrade ? putInGrade({ gradeKeys: column, grades, read }) : read,
    };
  };

  /** Nobody can say which grade's "Red" a teacher has, so they get none until somebody does. */
  const add = (
    one: SaidClass,
    { isStaff }: { isStaff: boolean },
  ): { grade: string | null; key: string } | null => {
    const { column, isUnclear, read } = readSaid(one);

    if (!read || (isStaff && isUnclear)) {
      return null;
    }

    const known = classes.get(read.key);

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
      shift: known?.shift ?? read.shift ?? readShift(one.shiftText),
    });

    const [only, ...others] = column;
    return { grade: only && others.length === 0 ? only : null, key: read.key };
  };

  const { classForRest } = answers;

  return {
    add,
    classes,
    nameDoubt: names.doubt,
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
