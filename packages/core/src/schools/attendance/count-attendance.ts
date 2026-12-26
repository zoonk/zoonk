import "server-only";
import { sql } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { type AttendanceCount, countAttendance } from "../places/attendance";
import { type YearRules } from "../places/year-schema";

export type CountedAttendance = {
  /** Each subject's own, where attendance is taken by lesson. */
  bySubject: ReadonlyMap<string, AttendanceCount>;
  all: AttendanceCount;
  /** The first day anybody said if they were here, which may be long after the year began. */
  since: string;
};

type Taken = { classSubjectId: string | null; enrollmentId: string; since: Date; taken: number };

/** What each student of these classes was here for and missed, up to a day. Nobody without a roll is in it. */
export async function readAttendanceCounts({
  classIds,
  db,
  rules,
  until = null,
}: {
  classIds: readonly string[];
  db: SchoolsDb;
  rules: Pick<YearRules, "attendance" | "stages">;
  /** Its last day, included. */
  until?: string | null;
}): Promise<Map<string, CountedAttendance>> {
  const [{ rows: taken }, marks] = await Promise.all([
    db.execute<Taken>(sql`
    SELECT due.id AS "enrollmentId", rolls.class_subject_id AS "classSubjectId", count(*)::int AS taken,
      min(rolls.day) AS since
    FROM attendance_rolls rolls CROSS JOIN LATERAL unnest(rolls.expected) AS due(id)
    WHERE rolls.class_id = ANY(${sql.param([...classIds])}::uuid[]) AND (${until}::date IS NULL OR rolls.day <= ${until}::date)
    GROUP BY due.id, rolls.class_subject_id`),
    db.query.attendanceMarks.findMany({
      columns: { code: true, enrollmentId: true },
      where: {
        classId: { in: [...classIds] },
        ...(until && { roll: { day: { lte: new Date(until) } } }),
      },
      with: { roll: { columns: { classSubjectId: true } } },
    }),
  ]);

  const marksOf = Map.groupBy(marks, ({ enrollmentId }) => enrollmentId);

  return new Map(
    [...Map.groupBy(taken, ({ enrollmentId }) => enrollmentId)].map(([enrollmentId, rows]) => {
      const own = marksOf.get(enrollmentId) ?? [];

      const count = (counted: readonly Taken[], coded: typeof own) =>
        countAttendance({
          codes: coded.map(({ code }) => code),
          rules,
          taken: counted.reduce((sum, row) => sum + row.taken, 0),
        });

      const bySubject = rows.flatMap((row) =>
        row.classSubjectId
          ? [
              [
                row.classSubjectId,
                count(
                  [row],
                  own.filter(({ roll }) => roll.classSubjectId === row.classSubjectId),
                ),
              ] as const,
            ]
          : [],
      );

      const [since = ""] = rows.map((row) => toIsoDay(row.since)).toSorted();

      return [enrollmentId, { all: count(rows, own), bySubject: new Map(bySubject), since }];
    }),
  );
}
