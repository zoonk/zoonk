import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";

const roomsSchema = z.object({
  /** Classes of the office's schools in a year that's open, with what they learn. */
  classes: z.array(
    z.object({
      gradeKeys: z.array(z.string()),
      id: z.string(),
      name: z.string(),
      schoolId: z.string(),
      subjectKeys: z.array(z.string()),
    }),
  ),
  /** The office's schools, by name. Its own alone for a school. */
  schools: z.array(z.object({ id: z.string(), name: z.string() })),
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
  run: async ({ reach, schools }, { days, schoolId }) => {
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
      with: { subjects: { columns: { subjectKey: true } } },
    });

    return {
      classes: classes.map(({ subjects, ...one }) => ({
        ...one,
        subjectKeys: subjects.map(({ subjectKey }) => subjectKey),
      })),
      schools: own.map(({ id, name }) => ({ id, name })),
    };
  },
});
