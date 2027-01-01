import { type Filter } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";

/** A null subject is the whole class. */
const teacherSchema = z.object({ name: z.string(), subjectKey: z.string().nullable() });

const roomsSchema = z.object({
  /** Classes of the office's schools in a year that's open, with what they learn. */
  classes: z.array(
    z.object({
      gradeKeys: z.array(z.string()),
      id: z.string(),
      name: z.string(),
      schoolId: z.string(),
      subjectKeys: z.array(z.string()),
      /** Whoever teaches it now, for the office to know whom to ask. */
      teachers: z.array(teacherSchema),
    }),
  ),
  /** The office's schools, by name. Its own alone for a school. */
  schools: z.array(
    z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      id: z.string(),
      name: z.string(),
    }),
  ),
});

export type RoundRooms = z.output<typeof roomsSchema>;

/** The classes a test many classes take could go to, in every school of a town, or of one school. */
export const listRoundRooms = defineSchoolList({
  area: "rounds",
  from: () => "everySchool",
  input: z.strictObject({
    /** Null before it's decided. */
    days: z.strictObject({ firstDay: z.iso.date(), lastDay: z.iso.date() }).nullable(),
    schoolId: uuidSchema(),
  }),
  name: "listRoundRooms",
  output: roomsSchema,
  run: async ({ now, reach, schools }, { days, schoolId }) => {
    const isTeaching = {
      ...liveRole(now),
      role: { in: ["substitute", "teacher", "teacherAlone"] },
    } satisfies Filter<"schoolRoles">;

    const person = { columns: { calledName: true, familyName: true, givenName: true } } as const;

    const own = schools
      .filter(({ id, kind, parentId }) =>
        id === schoolId ? kind !== "network" : parentId === schoolId,
      )
      .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const classes = await reach.schoolClasses.findMany({
      columns: { gradeKeys: true, id: true, name: true, schoolId: true },
      where: {
        schoolId: { in: own.map(({ id }) => id) },
        year: {
          state: "open",
          ...(days && {
            endsOn: { gte: parseIsoDay(days.firstDay) },
            startsOn: { lte: parseIsoDay(days.lastDay) },
          }),
        },
      },
      with: {
        roles: { columns: {}, where: isTeaching, with: { person } },
        subjects: {
          columns: { subjectKey: true },
          with: { roles: { columns: {}, where: isTeaching, with: { person } } },
        },
      },
    });

    return {
      classes: classes.map(({ roles, subjects, ...one }) => ({
        ...one,
        subjectKeys: subjects.map(({ subjectKey }) => subjectKey),
        teachers: [
          ...roles.map((role) => ({ name: getFullName(role.person), subjectKey: null })),
          ...subjects.flatMap(({ roles: teaching, subjectKey }) =>
            teaching.map((role) => ({ name: getFullName(role.person), subjectKey })),
          ),
        ],
      })),
      schools: own.map(({ color, crestUrl, id, name }) => ({ color, crestUrl, id, name })),
    };
  },
});
