import { sql } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

/** What attendance can be split by, as the database says each one's key. */
const KEYS = {
  class: sql`class_id::text`,
  day: sql`day::text`,
  grade: sql`grade_key`,
  month: sql`to_char(day, 'YYYY-MM')`,
  whole: sql`'whole'`,
} as const;

const partSchema = z.object({
  /** Times a student was away for a whole day. */
  away: z.int(),
  key: z.string(),
  /** Days each student was expected, added up. */
  of: z.int(),
  students: z.int(),
});

export type AttendancePart = z.output<typeof partSchema>;

type Asked = {
  classIds: string[];
  from: string;
  gradeKeys: string[];
  subjectKeys: string[];
  to: string;
};

/** Whether what was taken in classes that have the subject was for the day, and not for a lesson of it. */
async function isTakenByDay(
  db: SchoolsDb,
  { classIds, from, gradeKeys, subjectKeys, to }: Asked,
): Promise<boolean> {
  const taken = await db.query.attendanceRolls.findFirst({
    columns: { id: true },
    where: {
      classSubjectId: { isNull: true },
      day: { gte: parseIsoDay(from), lte: parseIsoDay(to) },
      schoolClass: {
        subjects: { subjectKey: { in: [...subjectKeys] } },
        ...(classIds.length > 0 && { id: { in: [...classIds] } }),
        ...(gradeKeys.length > 0 && { gradeKeys: { arrayOverlaps: [...gradeKeys] } }),
      },
    },
  });

  return taken !== undefined;
}

/**
 * How many came, by class, grade, day or month. A student counts once a day, however many lessons they had,
 * and is away only when every one of them says so: the same count as on Today. Asked about a subject, only
 * its own lessons say.
 */
export const countAttendanceBy = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({
    by: z.enum(["class", "day", "grade", "month", "whole"]),
    /** One class, for whoever has no more. */
    classId: uuidSchema().nullable(),
    /** Only these, or every class when there are none. */
    classIds: z.array(uuidSchema()),
    from: z.iso.date(),
    gradeKeys: z.array(z.string()),
    schoolId: uuidSchema(),
    /** Only their lessons, or the whole day when there are none. */
    subjectKeys: z.array(z.string()),
    to: z.iso.date(),
  }),
  name: "countAttendanceBy",
  output: z.object({
    /** It was asked of a subject, and was only taken for the whole day. */
    notBySubject: z.boolean(),
    parts: z.array(partSchema),
  }),
  run: async ({ db }, { by, classId, classIds, from, gradeKeys, subjectKeys, to }) => {
    const inClasses = classId ? [classId] : classIds;

    const parts = (
      await db.execute<AttendancePart>(sql`
      WITH came AS (
        SELECT roll.day, roll.class_id, enrollment.grade_key, enrollment.person_id,
          bool_and(mark.meaning IS NOT NULL AND mark.meaning IN ('excused', 'unexcused')) AS is_away
        FROM attendance_rolls roll
          CROSS JOIN LATERAL unnest(roll.expected) AS due(id)
          JOIN enrollments enrollment ON enrollment.id = due.id
          LEFT JOIN class_subjects subject ON subject.id = roll.class_subject_id
          LEFT JOIN attendance_marks mark ON mark.roll_id = roll.id AND mark.enrollment_id = due.id
        WHERE roll.day BETWEEN ${parseIsoDay(from)}::date AND ${parseIsoDay(to)}::date
          AND (${inClasses.length === 0} OR roll.class_id = ANY (${sql.param(inClasses)}::uuid[]))
          AND (${gradeKeys.length === 0} OR enrollment.grade_key = ANY (${sql.param(gradeKeys)}::text[]))
          AND (${subjectKeys.length === 0} OR subject.subject_key = ANY (${sql.param(subjectKeys)}::text[]))
          AND mark.meaning IS DISTINCT FROM 'notExpected'
        GROUP BY 1, 2, 3, 4
      )
      SELECT ${KEYS[by]} AS key, count(*)::int AS "of", (count(*) FILTER (WHERE is_away))::int AS away,
        count(DISTINCT person_id)::int AS students
      FROM came GROUP BY 1 ORDER BY 1`)
    ).rows;

    const asked = { classIds: inClasses, from, gradeKeys, subjectKeys, to };

    const notBySubject =
      subjectKeys.length > 0 && parts.length === 0 && (await isTakenByDay(db, asked));

    return { notBySubject, parts };
  },
  target: ({ classId, schoolId }) => (classId ? { class: classId } : { school: schoolId }),
});
