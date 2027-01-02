import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { normalizeString } from "@zoonk/utils/string";
import { refuse } from "../access/define-school-capability";
import { listFirstSubjects } from "../classes/subject-keys";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { oweSchoolWork } from "../due/school-due";
import { classLanguage, mayLearnLanguage } from "../language/class-language";
import { goingPast } from "../people/enroll";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type YearRules } from "../places/year-schema";
import { readYear } from "../years/saved-year";
import { makeClassKey } from "./existing-people";
import { type ListClass, type ListStudent } from "./list-contract";
import { type Ids, type SavedClasses, type Saving, pickMade } from "./saving";

/** The language of each class of Duolingo's reports, where it's missing, with its first lesson to write. */
async function addLanguages({
  classes,
  db,
  duolingo: { languages, loaded },
  idOf,
  now,
  rules,
}: Pick<Saving, "db" | "now"> & {
  classes: readonly ListClass[];
  duolingo: NonNullable<Saving["duolingo"]>;
  idOf: ReadonlyMap<string, string>;
  rules: YearRules;
}): Promise<string[]> {
  const wanted = classes.flatMap(({ gradeKeys, key }) => {
    const classId = idOf.get(key);
    const picked = languages[key];

    if (!classId || !picked) {
      return [];
    }

    const { grades, subjectKey } = classLanguage({
      check: true,
      gradeKeys,
      loaded,
      reads: picked.reads,
      rules,
      targetLanguage: picked.to,
    });

    return [{ classId, grades, id: randomUUIDv7(), subjectKey }];
  });

  if (wanted.length === 0) {
    return [];
  }

  const added = await db
    .insert(tables.classSubjects)
    .values(wanted)
    .onConflictDoNothing()
    .returning({ id: tables.classSubjects.id });

  for (const { id } of added) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await oweSchoolWork(db, { dueAt: now, kind: "writeLanguageLesson", rowId: id });
  }

  return added.map(({ id }) => id);
}

export async function saveClasses({
  db,
  duolingo,
  list,
  now,
  place,
  teaches,
  year,
}: Saving): Promise<SavedClasses> {
  const grades = listGradeNames(place.stages);

  const known = await db.query.schoolClasses.findMany({
    columns: { gradeKeys: true, id: true, name: true },
    where: { yearId: year.id },
  });

  const toKey = makeClassKey({ duolingo, grades });
  const idOf = new Map(known.map((one) => [toKey(one), one.id]));
  const names = new Set(known.map(({ name }) => name));
  const missing = list.classes.filter(({ key }) => !idOf.has(key));

  const made = missing.map((one: ListClass) => ({
    gradeKeys: one.gradeKeys,
    id: randomUUIDv7(),
    key: one.key,
    name: names.has(one.name) ? `${one.name} (${one.gradeKeys.join(", ")})` : one.name,
    shift: one.shift,
  }));

  if (made.length > 0) {
    await db
      .insert(tables.schoolClasses)
      .values(
        made.map(({ gradeKeys, id, name, shift }) => ({
          gradeKeys,
          id,
          name,
          shift,
          yearId: year.id,
        })),
      );
  }

  const { rules } = await readYear(db, year.id);

  // A child of a grade their class didn't teach until now brings it, with its subjects.
  const grown = known.flatMap(({ gradeKeys, id }) => {
    const said = list.classes.find(({ key }) => idOf.get(key) === id)?.gradeKeys ?? [];
    const more = said.filter((key) => !gradeKeys.includes(key));
    return more.length > 0 ? [{ gradeKeys: more, id, whole: [...gradeKeys, ...more] }] : [];
  });

  for (const { id, whole } of grown) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db
      .update(tables.schoolClasses)
      .set({ gradeKeys: whole })
      .where(eq(tables.schoolClasses.id, id))
      .returning({ id: tables.schoolClasses.id })
      .then(foundRow);
  }

  const allIds = new Map([...idOf, ...made.map(({ id, key }) => [key, id] as const)]);

  const learning = duolingo
    ? list.classes.filter(
        ({ gradeKeys, key }) =>
          duolingo.languages[key] && mayLearnLanguage({ gradeKeys, stages: rules.stages }),
      )
    : [];

  const languages = duolingo
    ? await addLanguages({ classes: learning, db, duolingo, idOf: allIds, now, rules })
    : [];

  // A class that came to learn a language has that alone, and any other has its grade's subjects.
  const isForLanguage = (key: string) => learning.some((one) => one.key === key);

  const subjects = [...made.filter(({ key }) => !isForLanguage(key)), ...grown].flatMap(
    ({ gradeKeys, id: classId }) =>
      listFirstSubjects({ gradeKeys, rules })
        .filter((subjectKey) => !teaches || teaches.includes(subjectKey))
        .map((subjectKey) => ({ classId, id: randomUUIDv7(), subjectKey })),
  );

  if (subjects.length > 0) {
    await db.insert(tables.classSubjects).values(subjects).onConflictDoNothing();
  }

  const saved = await db.query.classSubjects.findMany({
    columns: { id: true },
    where: { classId: { in: [...made, ...grown].map(({ id }) => id) } },
  });

  return { idOf: allIds, made, subjects: [...pickMade(subjects, saved), ...languages] };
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
  saving: { db, duolingo, list, place, today, year },
}: {
  classes: SavedClasses;
  ids: Ids;
  saving: Saving;
}): Promise<string[]> {
  const newClasses = new Set(classes.made.map(({ id }) => id));
  const firstDay = today < year.startsOn ? year.startsOn : today;

  const inYear = await db.query.enrollments.findMany({
    columns: { classId: true, endsOn: true, kind: true, number: true, personId: true },
    orderBy: { startsOn: "asc" },
    where: { ...goingPast(new Date(0)), schoolClass: { yearId: year.id } },
  });

  const elsewhere = await db.query.enrollments.findMany({
    columns: { personId: true },
    where: { endsOn: { isNull: true }, kind: "main", schoolClass: { yearId: { ne: year.id } } },
  });

  // Whoever leaves next week is in their class until then, and whoever left last week isn't.
  const still = inYear.filter(({ endsOn }) => endsOn === null || endsOn >= firstDay);

  const own = still.filter(({ kind }) => kind === "main");
  const hasOwn = new Set(own.map(({ personId }) => personId));
  const placed = new Set([...hasOwn, ...elsewhere.map(({ personId }) => personId)]);
  // A class that is nobody's own is a group beside theirs. A move to somebody's class is a person's to say.
  const isSomeones = new Set(own.map(({ classId }) => classId));

  const inClass = new Set(still.map(({ classId, personId }) => `${classId} ${personId}`));
  const hadClass = new Set(inYear.map(({ personId }) => personId));

  const wanted = list.students.flatMap((student) => {
    const personId = ids.get(student.id) ?? student.id;

    return student.classKeys.flatMap((key, index) => {
      const classId = classes.idOf.get(key);

      if (!classId) {
        return [];
      }

      // Learning a language with others is never a move to their class.
      const isGroup = hasOwn.has(personId) && (Boolean(duolingo) || !isSomeones.has(classId));
      const isMain = index === 0 && !isGroup;

      const isThere = isMain ? placed.has(personId) : inClass.has(`${classId} ${personId}`);

      return isThere ? [] : [{ classId, isMain, key, personId, student }];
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

    return entries.map(({ isMain, key, personId, student }) => ({
      classId,
      // A draft's places open with it.
      endsOn: year.state === "draft" ? year.endsOn : null,
      gradeKey: student.grades[key] ?? refuse("whichGrade"),
      id: randomUUIDv7(),
      kind: isMain ? ("main" as const) : ("extra" as const),
      number: numbers.get(student.id),
      personId,
      // Someone who had a class this year already comes into this one today.
      startsOn: hadClass.has(personId) ? firstDay : classStarts,
    }));
  });

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.enrollments).values(some);
  }

  return rows.map(({ id }) => id);
}
