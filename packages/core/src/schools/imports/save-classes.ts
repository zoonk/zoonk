import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { normalizeString } from "@zoonk/utils/string";
import { listSubjectKeys } from "../classes/subject-keys";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { readYear } from "../years/saved-year";
import { toClassKey } from "./existing-people";
import { type ListClass, type ListStudent } from "./list-contract";
import { type Ids, type SavedClasses, type Saving } from "./saving";

export async function saveClasses({ db, list, place, year }: Saving): Promise<SavedClasses> {
  const grades = listGradeNames(place.stages);

  const known = await db.schoolClass.findMany({
    select: { id: true, name: true },
    where: { yearId: year.id },
  });

  const idOf = new Map(known.map(({ id, name }) => [toClassKey(grades, name), id]));
  const names = new Set(known.map(({ name }) => name));
  const missing = list.classes.filter(({ key }) => !idOf.has(key));

  const made = missing.map((one: ListClass) => ({
    gradeKeys: one.gradeKeys,
    id: randomUUIDv7(),
    key: one.key,
    name: names.has(one.name) ? `${one.name} (${one.gradeKeys.join(", ")})` : one.name,
    shift: one.shift,
  }));

  await db.schoolClass.createMany({
    data: made.map(({ gradeKeys, id, name, shift }) => ({
      gradeKeys,
      id,
      name,
      shift,
      yearId: year.id,
    })),
  });

  const { rules } = await readYear(db, year.id);

  const subjects = made.flatMap(({ gradeKeys, id: classId }) =>
    listSubjectKeys({ gradeKeys, rules }).map((subjectKey) => ({
      classId,
      id: randomUUIDv7(),
      subjectKey,
    })),
  );

  await db.classSubject.createMany({ data: subjects });

  return {
    idOf: new Map([...idOf, ...made.map(({ id, key }) => [key, id] as const)]),
    made,
    subjects: subjects.map(({ id }) => id),
  };
}

function sortByRoll(students: ListStudent[], rollOrder: Place["rollOrder"]): ListStudent[] {
  const toSortName = ({ familyName, givenName }: ListStudent) =>
    normalizeString(
      rollOrder === "last-name"
        ? `${familyName ?? ""} ${givenName}`
        : `${givenName} ${familyName ?? ""}`,
    );

  return students.toSorted((first, second) => toSortName(first).localeCompare(toSortName(second)));
}

/** Their number in the list, or the next free one: a card and the way in need one for everybody. */
function numberStudents({
  rollOrder,
  students,
  taken,
}: {
  rollOrder: Place["rollOrder"];
  students: ListStudent[];
  taken: ReadonlySet<number>;
}): Map<string, number> {
  const used = new Set(taken);
  const numbers = new Map<string, number>();

  for (const { id, rollNumber } of students) {
    if (rollNumber && !used.has(rollNumber)) {
      used.add(rollNumber);
      numbers.set(id, rollNumber);
    }
  }

  let next = 1;

  for (const { id } of sortByRoll(students, rollOrder)) {
    if (!numbers.has(id)) {
      while (used.has(next)) {
        next += 1;
      }

      used.add(next);
      numbers.set(id, next);
    }
  }

  return numbers;
}

export async function saveEnrollments({
  classes,
  ids,
  saving: { db, list, place, today, year },
}: {
  classes: SavedClasses;
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  const newClasses = new Set(classes.made.map(({ id }) => id));

  const open = await db.enrollment.findMany({
    select: { classId: true, kind: true, number: true, personId: true },
    where: { endsOn: null },
  });

  const placed = new Set(
    open.filter(({ kind }) => kind === "main").map(({ personId }) => personId),
  );

  const inClass = new Set(open.map(({ classId, personId }) => `${classId} ${personId}`));

  const wanted = list.students.flatMap((student) => {
    const personId = ids.get(student.id) ?? student.id;

    return student.classKeys.flatMap((key, index) => {
      const classId = classes.idOf.get(key);
      const isMain = index === 0;

      return classId &&
        !(isMain ? placed : inClass).has(isMain ? personId : `${classId} ${personId}`)
        ? [{ classId, isMain, key, personId, student }]
        : [];
    });
  });

  const byClass = Map.groupBy(wanted, ({ classId }) => classId);

  const rows = [...byClass].flatMap(([classId, entries]) => {
    const numbers = numberStudents({
      rollOrder: place.rollOrder,
      students: entries.map(({ student }) => student),
      taken: new Set(
        open.flatMap((one) => (one.classId === classId && one.number ? [one.number] : [])),
      ),
    });

    const gradeKeys = list.classes.find(({ key }) => key === entries[0]?.key)?.gradeKeys ?? [];
    // A class that wasn't here had these students since the year began. Anyone new in another came today.
    const startsOn = newClasses.has(classId) || today < year.startsOn ? year.startsOn : today;

    return entries.map(({ isMain, personId, student }) => ({
      classId,
      gradeKey: gradeKeys[0] ?? "",
      id: randomUUIDv7(),
      kind: isMain ? ("main" as const) : ("extra" as const),
      number: numbers.get(student.id),
      personId,
      startsOn,
    }));
  });

  await db.enrollment.createMany({ data: rows });
  return rows.map(({ id }) => id);
}
