import "server-only";
import { sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readAttendanceCounts } from "../attendance/count-attendance";
import { findColumnScale } from "../marks/book-cell";
import { isHabit } from "../marks/mark-columns";
import { findAttendanceMinimum, getAttendanceShare } from "../places/attendance";
import { type MarkedScale, isMarked, passes, showMark, toNumber } from "../places/scale-values";
import { type YearRules } from "../places/year-schema";

/** What a rule changes in what's already there. */
export const gradingEffectsSchema = z.strictObject({
  /** Marks that read as another letter or word. */
  labels: z.number(),
  nowFail: z.number(),
  nowPass: z.number(),
  /** Students under the attendance line who weren't, and the other way round. */
  nowUnder: z.number(),
  underNoMore: z.number(),
});
export type GradingEffects = z.infer<typeof gradingEffectsSchema>;

type SavedMark = { grade: string; isHabit: boolean; value: number | string };

export async function readMarks(
  db: SchoolsDb,
  { grades, yearId }: { grades: readonly string[]; yearId: string },
): Promise<SavedMark[]> {
  const marks = await db.query.marks.findMany({
    columns: { level: true, number: true },
    where: {
      OR: [{ number: { isNotNull: true } }, { level: { isNotNull: true } }],
      enrollment: { gradeKey: { in: [...grades] }, schoolClass: { yearId } },
    },
    with: { column: { columns: { key: true } }, enrollment: { columns: { gradeKey: true } } },
  });

  return marks.flatMap(({ column, enrollment, level, number }) => {
    const value = level ?? number;

    return value === null ? [] : [{ grade: enrollment.gradeKey, isHabit: isHabit(column), value }];
  });
}

/**
 * What closed terms have on these grades' scales beside those marks: what filled itself, and all of whoever
 * went to another grade since. A closed term is always read on the scale it was earned on.
 */
export async function countClosedMarks(
  db: SchoolsDb,
  {
    grades,
    isHabit: ofHabits,
    yearId,
  }: {
    grades: readonly string[];
    /** Habits of work are on levels of their own, and everything else on the grade's scale. */
    isHabit: boolean;
    yearId: string;
  },
): Promise<number> {
  const keys = [...grades];

  const [row] = (
    await db.execute<{ count: number }>(sql`
    SELECT count(*)::int AS count
    FROM term_results result
      JOIN school_classes class ON class.id = result.class_id
      CROSS JOIN LATERAL jsonb_array_elements(result.calculated->'parts') part
      JOIN enrollments place ON place.id = (part->>'enrollmentId')::uuid
    WHERE class.year_id = ${yearId}::uuid AND result.term_key IS NOT NULL
      AND result.closed_at IS NOT NULL AND result.calculated->>'gradeKey' = ANY (${sql.param(keys)}::text[])
      AND part->'cell'->>'value' IS NOT NULL AND (part->>'kind' = 'habit') = ${ofHabits}
      AND NOT (part->'cell'->>'isTyped' = 'true' AND place.grade_key = ANY (${sql.param(keys)}::text[]))`)
  ).rows;

  return row?.count ?? 0;
}

function readMark({ scale, value }: { scale: MarkedScale; value: number | string }) {
  const number = toNumber({ scale, value });

  return {
    label: showMark({ language: "en", scale, value: number }).label,
    ok: passes({ scale, value: number }),
  };
}

function countMarks({
  after,
  before,
  marks,
}: {
  after: YearRules;
  before: YearRules;
  marks: readonly SavedMark[];
}): Pick<GradingEffects, "labels" | "nowFail" | "nowPass"> {
  const read = marks.flatMap(({ grade: gradeKey, isHabit: ofHabit, value }) => {
    const [was, is] = [before, after].map((rules) =>
      findColumnScale(rules, { gradeKey }, ofHabit ? "habit" : "byHand"),
    );

    return was && is && isMarked(was) && isMarked(is)
      ? [{ is: readMark({ scale: is, value }), was: readMark({ scale: was, value }) }]
      : [];
  });

  return {
    labels: read.filter(({ is, was }) => is.label !== was.label).length,
    nowFail: read.filter(({ is, was }) => was.ok && !is.ok).length,
    nowPass: read.filter(({ is, was }) => !was.ok && is.ok).length,
  };
}

/** Each student's share of the days taken so far. */
async function readShares(
  db: SchoolsDb,
  { grades, rules, yearId }: { grades: readonly string[]; rules: YearRules; yearId: string },
) {
  const enrollments = await db.query.enrollments.findMany({
    columns: { classId: true, gradeKey: true, id: true },
    where: { gradeKey: { in: [...grades] }, schoolClass: { yearId } },
  });

  const classIds = [...new Set(enrollments.map(({ classId }) => classId))];
  const counts = await readAttendanceCounts({ classIds, db, rules });

  return enrollments.flatMap(({ gradeKey: grade, id }) => {
    const count = counts.get(id)?.all;
    return count ? [{ grade, share: getAttendanceShare(count) }] : [];
  });
}

function isUnder({
  grade,
  rules,
  share,
}: {
  grade: string;
  rules: YearRules;
  share: number | null;
}): boolean {
  const minimum = findAttendanceMinimum({ grade, rules });
  return minimum !== null && share !== null && share < minimum.share;
}

async function countAttendanceEffects({
  after,
  before,
  db,
  grades,
  yearId,
}: {
  after: YearRules;
  before: YearRules;
  db: SchoolsDb;
  grades: readonly string[];
  yearId: string;
}): Promise<Pick<GradingEffects, "nowUnder" | "underNoMore">> {
  const shares = await readShares(db, { grades, rules: before, yearId });

  const read = shares.map(({ grade, share }) => ({
    is: isUnder({ grade, rules: after, share }),
    was: isUnder({ grade, rules: before, share }),
  }));

  return {
    nowUnder: read.filter(({ is, was }) => is && !was).length,
    underNoMore: read.filter(({ is, was }) => was && !is).length,
  };
}

/** Counted from the marks and rolls themselves. What a closed term decided isn't one of them: it stays. */
export async function countGradingEffects({
  marks,
  ...given
}: {
  after: YearRules;
  before: YearRules;
  db: SchoolsDb;
  grades: readonly string[];
  marks: readonly SavedMark[];
  yearId: string;
}): Promise<GradingEffects> {
  return { ...countMarks({ ...given, marks }), ...(await countAttendanceEffects(given)) };
}

export function changesAnything(effects: GradingEffects): boolean {
  return Object.values(effects).some((count) => count > 0);
}
