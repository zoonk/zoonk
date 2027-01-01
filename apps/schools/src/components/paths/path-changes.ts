import { type FoundStop, type PathRow } from "@zoonk/core/schools/paths/path-contract";

/**
 * What a teacher wants for one student in one subject instead of what's proposed. It's kept as what they want and not as
 * the path it made, so it holds when the paths are proposed again, such as with a lesson that's written now.
 */
type PathChange = {
  /** A path of their own, whoever else would do the same. */
  isApart?: boolean;
  isLeftOut?: boolean;
  /** What it's for. */
  skillId?: string;
  /** All of its activities in order, by `getStopId`. */
  stopIds?: readonly string[];
};

export type PathChanges = {
  /** By `getStudentKey`. */
  byStudent: Readonly<Record<string, PathChange>>;
  /** The paths to the skills they picked, the newest first. */
  picked: readonly PathRow[];
};

/** Students who'd do the same things. Nothing is given to those left out. */
export type ShownPath = PathRow & { isLeftOut: boolean };

type Student = PathRow["students"][number];

const NO_CHANGES: PathChanges = { byStudent: {}, picked: [] };

/** An activity's `key` changes once its lesson is written, and what it teaches doesn't. */
const getStopId = ({ kind, skillId }: FoundStop) => `${kind}:${skillId}`;

export const listStopIds = (stops: readonly FoundStop[]) => stops.map((stop) => getStopId(stop));

/** Nobody has two paths in one subject. */
export const getStudentKey = (
  { classSubjectId }: Pick<PathRow, "classSubjectId">,
  { enrollmentId }: Pick<Student, "enrollmentId">,
) => `${classSubjectId}:${enrollmentId}`;

/** What's proposed for a student, or the path to the skill picked instead. */
function findPath({
  changes: { byStudent, picked },
  row,
  student,
}: {
  changes: PathChanges;
  row: PathRow;
  student: Student;
}): PathRow {
  const { skillId } = byStudent[getStudentKey(row, student)] ?? {};

  const own =
    skillId &&
    picked.find(
      ({ classSubjectId, goal, students }) =>
        classSubjectId === row.classSubjectId &&
        goal.id === skillId &&
        students.some(({ enrollmentId }) => enrollmentId === student.enrollmentId),
    );

  return own || row;
}

/** The activities they want, those that are still there. */
function pickStops(
  { more, stops }: PathRow,
  stopIds: readonly string[] | undefined,
): Pick<PathRow, "more" | "stops"> {
  const all = [...stops, ...more];
  const wanted = stopIds?.flatMap((id) => all.find((stop) => getStopId(stop) === id) ?? []) ?? [];

  return wanted.length > 0
    ? { more: all.filter((stop) => !wanted.includes(stop)), stops: wanted }
    : { more, stops };
}

/** What's proposed with every change in it. Whoever ends up with the same changes stays together. */
export function showPaths({
  changes,
  proposed,
}: {
  changes: PathChanges;
  proposed: readonly PathRow[];
}): ShownPath[] {
  return proposed.flatMap((row) => {
    const each = row.students.map((student) => ({
      change: changes.byStudent[getStudentKey(row, student)] ?? {},
      path: findPath({ changes, row, student }),
      student,
    }));

    const groups = Map.groupBy(each, ({ change, path, student }) =>
      JSON.stringify([
        changes.picked.indexOf(path),
        change.isApart && student.enrollmentId,
        change.isLeftOut ?? false,
        change.stopIds,
      ]),
    );

    return [...groups.values()].flatMap((group) => {
      const [first] = group;

      return first
        ? [
            {
              ...first.path,
              ...pickStops(first.path, first.change.stopIds),
              isLeftOut: first.change.isLeftOut ?? false,
              students: group.map(({ student }) => student),
            },
          ]
        : [];
    });
  });
}

/** The same with one more change, for all of a row's students or only some. */
export function changePath({
  change,
  changes,
  row,
  students = row.students,
}: {
  change: PathChange;
  changes: PathChanges;
  row: PathRow;
  students?: readonly Student[];
}): PathChanges {
  const changed = students.map((student) => {
    const key = getStudentKey(row, student);
    return [key, { ...changes.byStudent[key], ...change }] as const;
  });

  return { ...changes, byStudent: { ...changes.byStudent, ...Object.fromEntries(changed) } };
}

/** By what the page was asked for. Looking at a lesson and coming back loses nothing, and closing the page does. */
const kept = new Map<string, PathChanges>();

export const readPathChanges = (page: string) => kept.get(page) ?? NO_CHANGES;

/** Whoever isn't proposed a path anymore, such as after getting theirs, starts over the next time they are. */
export function keepPathChanges({
  changes: { byStudent, picked },
  page,
  proposed,
}: {
  changes: PathChanges;
  page: string;
  proposed: readonly PathRow[];
}) {
  const keys = new Set(
    proposed.flatMap((row) => row.students.map((student) => getStudentKey(row, student))),
  );

  kept.set(page, {
    byStudent: Object.fromEntries(Object.entries(byStudent).filter(([key]) => keys.has(key))),
    picked,
  });
}
