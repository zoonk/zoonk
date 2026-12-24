import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { MOST_WRONG_TRIES, toFullName } from "./key-students";

/** A key of either kind that wrong tries stopped, with no other made since. */
const LOCKED_OUT = (["card", "pictures"] as const).map((kind) => ({
  keys: { none: { kind, stoppedAt: null }, some: { kind, wrongTries: { gte: MOST_WRONG_TRIES } } },
}));

/** More wrong tries than a class makes by itself in a day, so somebody may be guessing. */
const MANY_TRIES = 20;

/** Classes whose code saw too many wrong tries today, until a new code takes its place. */
function guessedAt({
  now,
  schools,
}: {
  now: Date;
  schools: readonly { id: string; timeZone: string }[];
}) {
  const tried = {
    OR: schools.map(({ id, timeZone }) => ({
      schoolId: id,
      triedOn: getSchoolDay({ now, timeZone }),
    })),
    kind: "classCode" as const,
    wrongTries: { gte: MANY_TRIES },
  };

  return {
    OR: [
      { keys: { some: { ...tried, stoppedAt: null } } },
      { keys: { none: { kind: "classCode" as const, stoppedAt: null }, some: tried } },
    ],
  };
}

/** Who tried too many times and can't get in, and where somebody may be guessing, in every class this person has. */
export const listLockedOut = defineSchoolList({
  area: "keys",
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listLockedOut",
  output: z.object({
    guessedAt: z.array(
      z.object({ classId: z.string(), className: z.string(), schoolId: z.string() }),
    ),
    students: z.array(
      z.object({
        classId: z.string(),
        className: z.string(),
        enrollmentId: z.string(),
        name: z.string(),
        schoolId: z.string(),
      }),
    ),
  }),
  run: async ({ now, reach, schools }) => {
    const classes = await reach.schoolClass.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, schoolId: true },
      where: guessedAt({ now, schools }),
    });

    const enrollments = await reach.enrollment.findMany({
      include: {
        person: { select: { calledName: true, familyName: true, givenName: true } },
        schoolClass: { select: { name: true } },
      },
      orderBy: { person: { searchName: "asc" } },
      where: { AND: [openOn({ now, schools }), { OR: LOCKED_OUT }] },
    });

    return {
      guessedAt: classes.map(({ id, name, schoolId }) => ({
        classId: id,
        className: name,
        schoolId,
      })),
      students: enrollments.map(({ classId, id, person, schoolClass, schoolId }) => ({
        classId,
        className: schoolClass.name,
        enrollmentId: id,
        name: toFullName(person),
        schoolId,
      })),
    };
  },
});
