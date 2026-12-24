import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { normalizeString } from "@zoonk/utils/string";
import { listSubjectKeys } from "../classes/subject-keys";
import { goingPast } from "../people/enroll";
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
  const firstDay = today < year.startsOn ? year.startsOn : today;

  const inYear = await db.enrollment.findMany({
    orderBy: { startsOn: "asc" },
    select: {
      classId: true,
      endsOn: true,
      gradeKey: true,
      kind: true,
      number: true,
      personId: true,
    },
    where: { ...goingPast(db, new Date(0)), schoolClass: { yearId: year.id } },
  });

  const elsewhere = await db.enrollment.findMany({
    select: { personId: true },
    where: { endsOn: null, kind: "main", schoolClass: { yearId: { not: year.id } } },
  });

  // Whoever leaves next week is in their class until then, and whoever left last week isn't.
  const still = inYear.filter(({ endsOn }) => endsOn === null || endsOn >= firstDay);

  const placed = new Set(
    [...still.filter(({ kind }) => kind === "main"), ...elsewhere].map(({ personId }) => personId),
  );

  const inClass = new Set(still.map(({ classId, personId }) => `${classId} ${personId}`));
  const gradeBefore = new Map(inYear.map(({ gradeKey, personId }) => [personId, gradeKey]));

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
    // A class that wasn't here had these students since the year began. Anyone new in another came today.
    const classStarts = newClasses.has(classId) ? year.startsOn : firstDay;

    const numbers = numberStudents({
      rollOrder: place.rollOrder,
      students: entries.map(({ student }) => student),
      taken: new Set(
        inYear.flatMap(({ endsOn, number, ...one }) =>
          one.classId === classId && number && (endsOn === null || endsOn >= classStarts)
            ? [number]
            : [],
        ),
      ),
    });

    const gradeKeys = list.classes.find(({ key }) => key === entries[0]?.key)?.gradeKeys ?? [];

    return entries.map(({ isMain, personId, student }) => {
      const before = gradeBefore.get(personId);

      return {
        classId,
        // A draft's places open with it.
        endsOn: year.state === "draft" ? year.endsOn : null,
        gradeKey: before && gradeKeys.includes(before) ? before : (gradeKeys[0] ?? ""),
        id: randomUUIDv7(),
        kind: isMain ? ("main" as const) : ("extra" as const),
        number: numbers.get(student.id),
        personId,
        // Someone who had a class this year already comes into this one today.
        startsOn: before === undefined ? classStarts : firstDay,
      };
    });
  });

  await db.enrollment.createMany({ data: rows });
  return rows.map(({ id }) => id);
}
