import { type Filter } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { MOST_WRONG_TRIES } from "./key-students";

/** A key of either kind that wrong tries stopped, with no other made since. */
const LOCKED_OUT = (["card", "pictures"] as const).map(
  (kind) =>
    ({
      NOT: { keys: { kind, stoppedAt: { isNull: true } } },
      keys: { kind, wrongTries: { gte: MOST_WRONG_TRIES } },
    }) satisfies Filter<"enrollments">,
);

/** More wrong tries than a class makes by itself in a day, so somebody may be guessing. */
const MANY_TRIES = 20;

/** Classes whose code saw too many wrong tries today, until a new code takes its place. */
function guessedAt({
  now,
  schools,
}: {
  now: Date;
  schools: readonly { id: string; timeZone: string }[];
}): Filter<"schoolClasses"> {
  if (schools.length === 0) {
    return { id: { in: [] } };
  }

  const tried = {
    OR: schools.map(({ id, timeZone }) => ({
      schoolId: id,
      triedOn: { eq: getSchoolDay({ now, timeZone }) },
    })),
    kind: "classCode" as const,
    wrongTries: { gte: MANY_TRIES },
  };

  return {
    OR: [
      { keys: { ...tried, stoppedAt: { isNull: true } } },
      { NOT: { keys: { kind: "classCode", stoppedAt: { isNull: true } } }, keys: tried },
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
    const classes = await reach.schoolClasses.findMany({
      columns: { id: true, name: true, schoolId: true },
      orderBy: { name: "asc" },
      where: guessedAt({ now, schools }),
    });

    const enrollments = await reach.enrollments.findMany({
      orderBy: { person: { searchName: "asc" } },
      where: { AND: [openOn({ now, schools }), { OR: LOCKED_OUT }] },
      with: { person: NAME_PARTS, schoolClass: { columns: { name: true } } },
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
        name: getFullName(person),
        schoolId,
      })),
    };
  },
});
