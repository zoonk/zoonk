import "server-only";
import { type Filter, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { roomSchema, subjectGradesSchema } from "../classes/class-shape";
import { getRollComparison } from "../classes/roll-order";
import { listFirstSubjects } from "../classes/subject-keys";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { type Place } from "../places/find-place";
import { type YearRules } from "../places/year-schema";
import { getNextGrade, nameNextClass } from "./move-up";
import { type SavedYear } from "./saved-year";

type Group = { classId: string; gradeKey: string; to: "leaves" | "new" | { classId: string } };
type Exception = { enrollmentId: string; to: "leaves" | "stays" | { classId: string } };

/** Whoever ended the year in a class of it. Someone who left in the middle isn't moved. */
export function inAtTheEnd({ rules }: Pick<SavedYear, "rules">) {
  return {
    OR: [{ endsOn: { isNull: true } }, { endsOn: { gte: new Date(rules.ends) } }],
    kind: "main",
  } satisfies Filter<"enrollments">;
}

/** A substitute's role has a last day, so it stays in the year it was given for. */
function readClasses({ db, from, now }: { db: SchoolsDb; from: SavedYear; now: Date }) {
  const isLasting = {
    endsAt: { isNull: true },
    startsAt: { lte: now },
  } satisfies Filter<"schoolRoles">;

  return db.query.schoolClasses.findMany({
    columns: { gradeKeys: true, id: true, name: true, room: true, shift: true },
    where: { yearId: from.id },
    with: {
      enrollments: {
        columns: { classId: true, gradeKey: true, id: true, personId: true },
        where: inAtTheEnd(from),
        with: { person: { columns: { familyName: true, givenName: true } } },
      },
      roles: {
        columns: { personId: true, role: true },
        where: { ...isLasting, reach: "schoolClass" },
      },
      subjects: {
        columns: { grades: true, id: true, subjectKey: true },
        with: { roles: { columns: { personId: true, role: true }, where: isLasting } },
      },
    },
  });
}

type ClassRow = Awaited<ReturnType<typeof readClasses>>[number];

/** Known by where they came from until the class is made. */
const newClassKey = ({ classId, gradeKey }: Pick<Group, "classId" | "gradeKey">) =>
  `new ${classId} ${gradeKey}`;

/** A class for each group that goes on into a grade the school didn't have, with the subjects it brings. */
function listNewClasses({
  classes,
  groups,
  rules,
}: {
  classes: readonly ClassRow[];
  groups: readonly Group[];
  rules: YearRules;
}) {
  const taken = new Set(classes.map(({ name }) => name));

  return groups.flatMap((group) => {
    const from = classes.find(({ id }) => id === group.classId);

    if (group.to !== "new" || !from) {
      return [];
    }

    const next =
      getNextGrade({ grade: group.gradeKey, stages: rules.stages }) ?? refuse("wrongGrade");

    const name =
      nameNextClass({
        from: from.name,
        grade: group.gradeKey,
        next,
        stages: rules.stages,
        taken,
      }) ?? refuse("nameTaken");

    taken.add(name);

    return [
      {
        gradeKeys: [next],
        id: newClassKey(group),
        name,
        roles: [],
        room: from.room,
        shift: from.shift,
        subjects: listFirstSubjects({ gradeKeys: [next], rules }).map((subjectKey) => ({
          grades: [],
          roles: [],
          subjectKey,
        })),
      },
    ];
  });
}

function getNext({
  classes,
  exceptions,
  groups,
  rules,
  student,
}: {
  classes: readonly ClassRow[];
  exceptions: ReadonlyMap<string, Exception["to"]>;
  groups: readonly Group[];
  rules: YearRules;
  student: ClassRow["enrollments"][number];
}): { classId: string; gradeKey: string } | null {
  const { classId, gradeKey } = student;

  const to =
    exceptions.get(student.id) ??
    groups.find((group) => group.classId === classId && group.gradeKey === gradeKey)?.to ??
    refuse("placeEveryone");

  if (to === "leaves") {
    return null;
  }

  if (to === "stays") {
    return { classId, gradeKey };
  }

  const next = getNextGrade({ grade: gradeKey, stages: rules.stages });

  if (to === "new") {
    return next ? { classId: newClassKey(student), gradeKey: next } : refuse("wrongGrade");
  }

  const goesTo = classes.find(({ id }) => id === to.classId);

  return next && goesTo?.gradeKeys.includes(next)
    ? { classId: to.classId, gradeKey: next }
    : refuse("wrongGrade");
}

/**
 * Last year's classes in a new year, with the same subjects, courses and teachers, and each student where
 * they go next. Hours aren't copied: a timetable is new every year, and an old one would say the wrong
 * class is on now.
 */
export async function copyClasses({
  db,
  exceptions,
  from,
  groups,
  now,
  rollOrder,
  to,
}: {
  db: SchoolsDb;
  exceptions: readonly Exception[];
  from: SavedYear;
  groups: readonly Group[];
  now: Date;
  rollOrder: Place["rollOrder"];
  to: { id: string; rules: YearRules };
}): Promise<number> {
  const classes = await readClasses({ db, from, now });
  const next = [...classes, ...listNewClasses({ classes, groups, rules: to.rules })];

  if (next.length === 0) {
    return 0;
  }

  const madeClasses = await db
    .insert(tables.schoolClasses)
    .values(
      next.map(({ gradeKeys, name, room, shift }) => ({
        gradeKeys,
        name,
        room: roomSchema.parse(room),
        shift,
        yearId: to.id,
      })),
    )
    .returning({ id: tables.schoolClasses.id, name: tables.schoolClasses.name });

  const idByName = new Map(madeClasses.map(({ id, name }) => [name, id]));
  const newIds = new Map(next.map(({ id, name }) => [id, idByName.get(name) ?? ""]));

  const subjectRows = next.flatMap(({ id, subjects }) =>
    subjects.map(({ grades, subjectKey }) => ({
      classId: newIds.get(id) ?? "",
      grades: subjectGradesSchema.parse(grades).map(({ gift: _press, ...grade }) => grade),
      subjectKey,
    })),
  );

  const madeSubjects =
    subjectRows.length > 0
      ? await db
          .insert(tables.classSubjects)
          .values(subjectRows)
          .returning({
            classId: tables.classSubjects.classId,
            id: tables.classSubjects.id,
            subjectKey: tables.classSubjects.subjectKey,
          })
      : [];

  const findSubject = (classId: string, subjectKey: string) =>
    madeSubjects.find(
      (subject) => subject.classId === newIds.get(classId) && subject.subjectKey === subjectKey,
    )?.id;

  const roleRows = next.flatMap(({ id, roles, subjects }) => [
    ...roles.map((role) => ({
      ...role,
      classId: newIds.get(id),
      reach: "schoolClass" as const,
      startsAt: now,
    })),
    ...subjects.flatMap((subject) =>
      subject.roles.map((role) => ({
        ...role,
        classSubjectId: findSubject(id, subject.subjectKey),
        reach: "classSubject" as const,
        startsAt: now,
      })),
    ),
  ]);

  if (roleRows.length > 0) {
    await db.insert(tables.schoolRoles).values(roleRows).onConflictDoNothing();
  }

  const toException = new Map(
    exceptions.map(({ enrollmentId, to: goesTo }) => [enrollmentId, goesTo]),
  );

  const compare = getRollComparison({ language: to.rules.languages[0], rollOrder });

  const moving = classes
    .flatMap(({ enrollments }) => enrollments)
    .toSorted((a, b) => compare(a.person, b.person))
    .flatMap((student) => {
      const goesTo = getNext({
        classes,
        exceptions: toException,
        groups,
        rules: from.rules,
        student,
      });

      return goesTo ? [{ ...goesTo, personId: student.personId }] : [];
    });

  const rows = [...Map.groupBy(moving, ({ classId }) => classId)].flatMap(([classId, students]) =>
    students.map(({ gradeKey, personId }, index) => ({
      classId: newIds.get(classId) ?? "",
      // One person has one open place. This one opens with its year, so today's stays theirs until then.
      endsOn: new Date(to.rules.ends),
      gradeKey,
      number: index + 1,
      personId,
      startsOn: new Date(to.rules.starts),
    })),
  );

  for (const some of chunk(rows, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.insert(tables.enrollments).values(some);
  }

  return moving.length;
}
