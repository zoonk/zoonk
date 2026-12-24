import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readAttendanceCounts } from "../attendance/count-attendance";
import { findAttendanceMinimum, getAttendanceShare } from "../places/attendance";
import { ruleFor } from "../places/rule-for";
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

type SavedMark = { grade: string; value: number | string };

export async function readMarks(
  db: SchoolsDb,
  { grades, yearId }: { grades: readonly string[]; yearId: string },
): Promise<SavedMark[]> {
  const marks = await db.mark.findMany({
    select: { enrollment: { select: { gradeKey: true } }, level: true, number: true },
    where: {
      OR: [{ number: { not: null } }, { level: { not: null } }],
      enrollment: { gradeKey: { in: [...grades] }, schoolClass: { yearId } },
    },
  });

  return marks.flatMap(({ enrollment, level, number }) => {
    const value = level ?? number;
    return value === null ? [] : [{ grade: enrollment.gradeKey, value }];
  });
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
  const read = marks.flatMap(({ grade, value }) => {
    const [was, is] = [before, after].map((rules) =>
      ruleFor({ grade, rules: rules.scales, stages: rules.stages }),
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
  const enrollments = await db.enrollment.findMany({
    select: { classId: true, gradeKey: true, id: true },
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
