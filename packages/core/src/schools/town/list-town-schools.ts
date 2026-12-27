import { tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { checkOpen } from "../access/check-open";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { FEWEST_STUDENTS } from "../results/small-groups";
import { type Came, countHere, countStudents, findLateStarts } from "./count-schools";

export const cameSchema = z.object({ here: z.int(), of: z.int() }).meta({ id: "StudentsHere" });

/** What a town reads of one of its schools, in counts alone. */
export const townSchoolSchema = z.object({
  color: z.string().nullable(),
  crestUrl: z.string().nullable(),
  /** Who's there today, in the classes that said so far. Null while none did, and for a handful of students. */
  here: cameSchema.nullable(),
  id: z.string(),
  /** When a school none of whose classes took today's attendance is late with it. Null once one did. */
  lateAt: z.iso.datetime().nullable(),
  name: z.string(),
  /** Whether it began: somebody signed in, and it has students. */
  start: z.enum(["nobodyIn", "noStudents", "ready"]),
  /** Null for fewer than five. */
  students: z.int().nullable(),
});

const STAFF = ["staff"] as const;

/** A number of a handful of students is a child's, not a school's. */
export const hideFew = (count: number) => (count < FEWEST_STUDENTS ? null : count);

export function showCame(came: Came | undefined): z.output<typeof cameSchema> | null {
  return came && came.of >= FEWEST_STUDENTS ? { here: came.here, of: came.of } : null;
}

/** A school may take attendance another way, and then nobody waits for it here. */
export function takesAttendance(school: SchoolFacts): boolean {
  return checkOpen(school, { action: "see", area: "attendance", audiences: STAFF }) !== "absent";
}

export const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

/**
 * Every school of a town, by name, with what says whether it's all right today. How many came is counted, so it
 * isn't `attendance`, whose reads name who didn't, and which a town's office doesn't have.
 */
export const listTownSchools = defineSchoolList({
  area: "classes",
  from: ({ schoolId }) => ({ town: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema().describe("The town's") }),
  name: "listTownSchools",
  output: z.object({ asOf: z.iso.datetime(), schools: z.array(townSchoolSchema) }),
  run: async ({ now, reach, schools, wholeIds }, { schoolId: townId }) => {
    const inside = schools.filter(({ id }) => id !== townId && wholeIds.includes(id));
    const counting = { now, reach, schools: inside };
    const taking = inside.filter((school) => takesAttendance(school));

    const [students, came, signedIn] = await Promise.all([
      countStudents({ ...counting, by: "schoolId" }),
      countHere({ ...counting, by: "schoolId", schools: taking }),
      reach.schoolPeople
        .select(
          { schoolId: tables.schoolPeople.schoolId },
          { logins: true, schoolId: { in: inside.map(({ id }) => id) } },
        )
        .groupBy(tables.schoolPeople.schoolId),
    ]);

    const begun = new Set(signedIn.map((person) => person.schoolId));

    const lateAt = await findLateStarts({
      ...counting,
      schools: taking.filter(({ id }) => !came.has(id) && students.has(id)),
    });

    const findStart = (id: string) => {
      if (!begun.has(id)) {
        return "nobodyIn" as const;
      }

      return students.has(id) ? ("ready" as const) : ("noStudents" as const);
    };

    return {
      asOf: now.toISOString(),
      schools: inside
        .map(({ color, crestUrl, id, name }) => ({
          color,
          crestUrl,
          here: showCame(came.get(id)),
          id,
          lateAt: lateAt.get(id) ?? null,
          name,
          start: findStart(id),
          students: hideFew(students.get(id) ?? 0),
        }))
        .toSorted(byName),
    };
  },
});
