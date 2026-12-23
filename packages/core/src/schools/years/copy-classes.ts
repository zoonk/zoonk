import "server-only";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { roomSchema, subjectGradesSchema } from "../classes/class-shape";
import { getRollComparison } from "../classes/roll-order";
import { type Place } from "../places/find-place";
import { type YearRules } from "../places/year-schema";
import { getNextGrade } from "./move-up";
import { type SavedYear } from "./saved-year";

type GoesTo = "leaves" | { classId: string };
type Group = { classId: string; gradeKey: string; to: GoesTo };
type Exception = { enrollmentId: string; to: GoesTo | "stays" };

/** Whoever ended the year in a class of it. Someone who left in the middle isn't moved. */
export function inAtTheEnd({ rules }: Pick<SavedYear, "rules">) {
  return {
    OR: [{ endsOn: null }, { endsOn: { gte: new Date(rules.ends) } }],
    kind: "main" as const,
  };
}

/** A substitute's role has a last day, so it stays in the year it was given for. */
function readClasses({ db, from, now }: { db: SchoolsDb; from: SavedYear; now: Date }) {
  const roles = {
    select: { personId: true, role: true },
    where: { endsAt: null, startsAt: { lte: now } },
  };

  return db.schoolClass.findMany({
    select: {
      enrollments: {
        select: {
          classId: true,
          gradeKey: true,
          id: true,
          person: { select: { familyName: true, givenName: true } },
          personId: true,
        },
        where: inAtTheEnd(from),
      },
      gradeKeys: true,
      id: true,
      name: true,
      roles: { ...roles, where: { ...roles.where, reach: "schoolClass" } },
      room: true,
      shift: true,
      subjects: { select: { grades: true, id: true, roles, subjectKey: true } },
    },
    where: { yearId: from.id },
  });
}

type ClassRow = Awaited<ReturnType<typeof readClasses>>[number];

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

  const madeClasses = await db.schoolClass.createManyAndReturn({
    data: classes.map(({ gradeKeys, name, room, shift }) => ({
      gradeKeys,
      name,
      room: roomSchema.parse(room),
      shift,
      yearId: to.id,
    })),
    select: { id: true, name: true },
  });

  const idByName = new Map(madeClasses.map(({ id, name }) => [name, id]));
  const newIds = new Map(classes.map(({ id, name }) => [id, idByName.get(name) ?? ""]));

  const madeSubjects = await db.classSubject.createManyAndReturn({
    data: classes.flatMap(({ id, subjects }) =>
      subjects.map(({ grades, subjectKey }) => ({
        classId: newIds.get(id) ?? "",
        grades: subjectGradesSchema.parse(grades),
        subjectKey,
      })),
    ),
    select: { classId: true, id: true, subjectKey: true },
  });

  const findSubject = (classId: string, subjectKey: string) =>
    madeSubjects.find(
      (subject) => subject.classId === newIds.get(classId) && subject.subjectKey === subjectKey,
    )?.id;

  await db.schoolRole.createMany({
    data: classes.flatMap(({ id, roles, subjects }) => [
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
    ]),
    skipDuplicates: true,
  });

  const toException = new Map(
    exceptions.map(({ enrollmentId, to: goesTo }) => [enrollmentId, goesTo]),
  );

  const compare = getRollComparison({ language: to.rules.languages[0], rollOrder });

  const moving = classes
    .flatMap(({ enrollments }) => enrollments)
    .toSorted((a, b) => compare(a.person, b.person))
    .flatMap((student) => {
      const next = getNext({
        classes,
        exceptions: toException,
        groups,
        rules: from.rules,
        student,
      });

      return next ? [{ ...next, personId: student.personId }] : [];
    });

  await db.enrollment.updateMany({
    data: { endsOn: new Date(from.rules.ends) },
    where: { endsOn: null, schoolClass: { yearId: from.id } },
  });

  await db.enrollment.createMany({
    data: [...Map.groupBy(moving, ({ classId }) => classId)].flatMap(([classId, students]) =>
      students.map(({ gradeKey, personId }, index) => ({
        classId: newIds.get(classId) ?? "",
        gradeKey,
        number: index + 1,
        personId,
        startsOn: new Date(to.rules.starts),
      })),
    ),
  });

  return moving.length;
}
