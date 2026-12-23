import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { listExpectedStudents } from "../attendance/expected-students";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { readAlerts } from "./read-alerts";
import { readTheirSubjects } from "./their-subjects";

export const shownNameSchema = z.object({
  full: z.string(),
  initials: z.string(),
  short: z.string(),
});

const classSchema = z.object({
  id: z.string(),
  languages: z.array(z.string()),
  /** What this person may also do here, so the page offers only that. */
  may: z.object({ seeAttendance: z.boolean(), writeNotes: z.boolean() }),
  name: z.string(),
  schoolId: z.string(),
  students: z.array(
    z.object({
      /** What everyone with them must know, such as an allergy. */
      alerts: z.array(z.string()),
      enrollmentId: z.string(),
      name: shownNameSchema,
      number: z.int().nullable(),
      personId: z.string(),
    }),
  ),
  /** The subjects this person teaches here, or all of them. */
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  yearIsClosed: z.boolean(),
});
export type SeenClass = z.output<typeof classSchema>;

/** A class and its students today, in the order the school keeps them. */
export const seeClass = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClass",
  output: classSchema,
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const row = await db.schoolClass.findUniqueOrThrow({
      include: { subjects: { orderBy: { id: "asc" } }, year: true },
      where: { id: classId },
    });

    const { languages, subjects } = yearRulesSchema.parse(row.year.rules);
    const names = new Map(subjects.map(({ key, name }) => [key, name]));
    const isTheirs = await readTheirSubjects({ classId, db, now, personId: actor.personId });
    const isClosed = row.year.state === "closed";

    const students = await listExpectedStudents({
      classId,
      day: isClosed ? row.year.endsOn : getSchoolDay({ now, timeZone: school.timeZone }),
      db,
      expected: null,
      school,
    });

    const alerts = await readAlerts({ db, personIds: students.map(({ personId }) => personId) });

    return {
      id: classId,
      languages,
      may: {
        seeAttendance: may("see", "attendance"),
        writeNotes: !isClosed && may("change", "notes"),
      },
      name: row.name,
      schoolId: school.id,
      students: students.map((student) => ({
        ...student,
        alerts: alerts.get(student.personId) ?? [],
      })),
      subjects: row.subjects
        .filter(({ id }) => isTheirs(id))
        .map(({ id, subjectKey }) => ({
          id,
          key: subjectKey,
          name: names.get(subjectKey) ?? { en: subjectKey },
        })),
      yearIsClosed: isClosed,
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
