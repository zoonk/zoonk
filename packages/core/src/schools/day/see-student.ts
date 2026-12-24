import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { readAlerts } from "./read-alerts";
import { shownNameSchema } from "./see-class";
import { getFullName, getInitials } from "./shown-name";

const ofPerson = z.strictObject({ personId: uuidSchema() });

/** Who a student is at their school, and which parts of their page this person may open. */
export const seeStudent = defineSchoolRead({
  area: "people",
  input: ofPerson,
  name: "seeStudent",
  output: z.object({
    alerts: z.array(z.string()),
    classes: z.array(z.object({ id: z.string(), name: z.string() })),
    may: z.object({
      seeAttendance: z.boolean(),
      seeFamily: z.boolean(),
      seeLearning: z.boolean(),
      seeNotes: z.boolean(),
      writeNotes: z.boolean(),
    }),
    name: shownNameSchema,
    schoolId: z.string(),
  }),
  run: async ({ db, may, now, school }, { personId }) => {
    const person = await db.schoolPerson.findUniqueOrThrow({
      include: {
        enrollments: {
          include: { schoolClass: { select: { id: true, name: true } } },
          orderBy: { kind: "asc" },
          where: openOn({ now, schools: [school] }),
        },
      },
      where: { id: personId },
    });

    const alerts = await readAlerts({ db, personIds: [personId] });

    return {
      alerts: alerts.get(personId) ?? [],
      classes: person.enrollments.map(({ schoolClass }) => schoolClass),
      may: {
        seeAttendance: may("see", "attendance"),
        seeFamily: may("see", "contacts"),
        seeLearning: may("see", "learning"),
        seeNotes: may("see", "notes"),
        writeNotes: may("change", "notes"),
      },
      name: {
        full: getFullName(person),
        initials: getInitials(person),
        short: person.calledName ?? person.givenName,
      },
      schoolId: school.id,
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** How much of what they met in each subject a student knows now, in the class they're in. */
export const seeStudentLearning = defineSchoolRead({
  area: "learning",
  complete: async (seen) => ({ ...seen, subjects: await nameCourses(seen.subjects) }),
  input: ofPerson,
  name: "seeStudentLearning",
  output: z.object({
    languages: z.array(z.string()),
    subjects: z.array(
      z.object({ key: z.string(), known: z.int(), met: z.int(), name: localizedSchema }),
    ),
  }),
  run: async ({ db, now, school }, { personId }) => {
    const enrollment = await db.enrollment.findFirst({
      include: { schoolClass: { include: { year: true } } },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    if (!enrollment) {
      return { languages: [], subjects: [] };
    }

    const { languages, subjects } = yearRulesSchema.parse(enrollment.schoolClass.year.rules);

    const rows = await db.$queryRaw<{ key: string; known: number; met: number }[]>`
      SELECT subject.subject_key AS key, count(*)::int AS met,
        count(*) FILTER (WHERE known.state IN ('solid', 'mastered'))::int AS known
      FROM (
        SELECT DISTINCT given.class_subject_id, answer.skill_id
        FROM work_answers answer
        JOIN assignments given ON given.id = answer.assignment_id
        WHERE answer.person_id = ${personId}::uuid AND given.class_id = ${enrollment.classId}::uuid
          AND answer.skill_id IS NOT NULL AND answer.verdict IN ('right', 'wrong')
      ) met
      JOIN class_subjects subject ON subject.id = met.class_subject_id
      JOIN masteries known ON known.person_id = ${personId}::uuid AND known.skill_id = met.skill_id
      GROUP BY subject.subject_key`;

    const order = new Map(subjects.map(({ key }, index) => [key, index]));
    const names = new Map(subjects.map(({ key, name }) => [key, name]));

    return {
      languages,
      subjects: rows
        .toSorted((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0))
        .map((row) => ({ ...row, name: names.get(row.key) ?? { en: row.key } })),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** The adults who take care of a student, and who may pick them up. */
export const seeStudentFamily = defineSchoolRead({
  area: "contacts",
  input: ofPerson,
  name: "seeStudentFamily",
  output: z.array(
    z.object({
      id: z.string(),
      mayPickUp: z.boolean(),
      name: shownNameSchema,
      relation: z.string(),
    }),
  ),
  run: async ({ db }, { personId }) => {
    const guardians = await db.guardian.findMany({
      include: { adult: true },
      orderBy: { createdAt: "asc" },
      where: { childId: personId },
    });

    return guardians.map(({ adult, id, mayPickUp, relation }) => ({
      id,
      mayPickUp,
      name: {
        full: getFullName(adult),
        initials: getInitials(adult),
        short: adult.calledName ?? adult.givenName,
      },
      relation,
    }));
  },
  target: ({ personId }) => ({ person: personId }),
});
