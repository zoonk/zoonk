import { type RoundCopies } from "./list-copies";
import { type RoundRooms } from "./list-rooms";
import { type SeenRound } from "./see-round";

type Room = RoundRooms["classes"][number];

/** The tests of a round a class takes: those of its grades, in the subjects it has. */
function listTestsOf(
  { gradeKeys, subjectKeys }: Pick<Room, "gradeKeys" | "subjectKeys">,
  tests: SeenRound["tests"],
): SeenRound["tests"] {
  return tests.filter(
    ({ gradeKey, subjectKey }) => gradeKeys.includes(gradeKey) && subjectKeys.includes(subjectKey),
  );
}

/** The classes that get a round as it is now. */
export function listClassesOf(
  { forSchoolIds, tests }: Pick<SeenRound, "forSchoolIds" | "tests">,
  { classes }: RoundRooms,
): Room[] {
  return classes.filter(
    (one) =>
      (forSchoolIds.length === 0 || forSchoolIds.includes(one.schoolId)) &&
      listTestsOf(one, tests).length > 0,
  );
}

export type Progress = {
  /** The class's tests, for a school that made it. Empty for a town, which never opens one. */
  assignmentIds: string[];
  done: number;
  /** Classes whose teacher picked how and when they take it. */
  given: number;
  id: string;
  name: string;
  of: number;
};

/** A class that still owes some of a round's tests, and who gives them. */
export type ClassLeft = {
  /** Its tests, for a school that made them. Empty for a town, which never opens one. */
  assignmentIds: string[];
  id: string;
  name: string;
  schoolId: string;
  /** The subjects left, where the class has others of this round. */
  subjectKeys: string[];
  teachers: string[];
};

/** Whoever teaches one of these subjects there, or has the whole class where nobody is named for it. */
function listTeachers({ teachers }: Pick<Room, "teachers">, subjectKeys: readonly string[]) {
  const names = subjectKeys.flatMap((key) => {
    const own = teachers.filter(({ subjectKey }) => subjectKey === key);
    const some = own.length > 0 ? own : teachers.filter(({ subjectKey }) => subjectKey === null);
    return some.map(({ name }) => name);
  });

  return [...new Set(names)];
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

/**
 * How far a round is: classes that finished every test of it, of all that have one, in each school of a town, and in
 * each class of one school. A class whose copy is on its way counts already.
 */
export function readProgress({
  copies,
  rooms,
  round,
}: {
  copies: RoundCopies;
  rooms: RoundRooms;
  round: Pick<SeenRound, "forSchoolIds" | "isTown" | "tests">;
}): {
  done: number;
  hasStarted: boolean;
  /** By name, the classes that aren't done. */
  left: ClassLeft[];
  /** A town's schools with no class that takes it, by name. */
  notIn: { id: string; name: string }[];
  of: number;
  rows: Progress[];
} {
  const classes = listClassesOf(round, rooms);

  const isIn = new Set(
    copies.flatMap((one) => (one.isIn ? [`${one.classId}:${one.roundTestId}`] : [])),
  );

  const given = new Set(copies.flatMap(({ classId, isGiven }) => (isGiven ? [classId] : [])));

  const each = classes.map((one) => {
    const own = listTestsOf(one, round.tests);
    const done = own.filter(({ id }) => isIn.has(`${one.id}:${id}`)).length;

    return {
      done,
      given: given.has(one.id) ? 1 : 0,
      id: one.id,
      name: one.name,
      of: own.length,
      schoolId: one.schoolId,
    };
  });

  const assignmentsOf = (id: string) =>
    copies.flatMap(({ assignmentId, classId }) => (classId === id ? [assignmentId] : []));

  const isDone = ({ done, of }: Pick<Progress, "done" | "of">) => done === of;

  const rows = round.isTown
    ? rooms.schools.flatMap(({ id, name }) => {
        const own = each.filter(({ schoolId }) => schoolId === id);
        const done = own.filter((one) => isDone(one)).length;
        const givenHere = own.reduce((sum, one) => sum + one.given, 0);

        return own.length > 0
          ? [{ assignmentIds: [], done, given: givenHere, id, name, of: own.length }]
          : [];
      })
    : each
        .map(({ schoolId: _school, ...one }) => ({ ...one, assignmentIds: assignmentsOf(one.id) }))
        .toSorted((a, b) => byName(a, b));

  const left = classes.flatMap((one) => {
    const own = listTestsOf(one, round.tests);
    const owed = own.filter(({ id }) => !isIn.has(`${one.id}:${id}`));
    const subjectKeys = [...new Set(owed.map(({ subjectKey }) => subjectKey))];

    return owed.length > 0
      ? [
          {
            assignmentIds: round.isTown ? [] : assignmentsOf(one.id),
            id: one.id,
            name: one.name,
            schoolId: one.schoolId,
            subjectKeys: own.length > 1 ? subjectKeys : [],
            teachers: listTeachers(one, subjectKeys),
          },
        ]
      : [];
  });

  return {
    done: each.filter((one) => isDone(one)).length,
    hasStarted: copies.some(({ isGiven }) => isGiven),
    left: left.toSorted((a, b) => byName(a, b)),
    notIn: round.isTown
      ? rooms.schools.filter(({ id }) => classes.every(({ schoolId }) => schoolId !== id))
      : [],
    of: each.length,
    rows,
  };
}
