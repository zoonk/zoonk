import { type AttendanceCount, getAttendanceShare } from "./attendance";
import { type Passing } from "./place-schema";
import { ruleFor } from "./rule-for";
import {
  type MarkValue,
  type MarkedScale,
  fromShare,
  getBetter,
  getWorse,
  passes,
  roundResult,
  toNumber,
} from "./scale-values";
import { averageOf } from "./term-result";
import { type YearRules } from "./year-schema";

/** A term this school has no mark for, before the student arrived or after they left. */
export const ELSEWHERE = "elsewhere";
/** The student had their chance to recover and didn't take it. */
export const MISSED = "missed";

type RecoveryRule = NonNullable<Extract<Passing, { kind: "marks" }>["recovery"]>;

export type SubjectMark = {
  missing: number;
  /** Whether the recovery is behind them: taken, or missed. */
  recovered: boolean;
  value: number | null;
};

function addAttendance({
  attendance,
  grade,
  rules,
  scale,
  value,
}: {
  attendance: AttendanceCount | null;
  grade: string;
  rules: YearRules;
  scale: MarkedScale;
  value: number;
}): number {
  const rule = ruleFor({ grade, rules: rules.attendance.inMark, stages: rules.stages });

  if (!rule || !attendance) {
    return value;
  }

  const counted = rule.ignoreExcused
    ? { ...attendance, excused: 0, expected: attendance.expected - attendance.excused }
    : attendance;

  const share = getAttendanceShare(counted);

  return share === null
    ? value
    : value * (1 - rule.weight) + fromShare({ scale, share }) * rule.weight;
}

function recover({
  mark,
  recovery,
  rule,
  scale,
}: {
  mark: number;
  recovery: number;
  rule: RecoveryRule;
  scale: MarkedScale;
}): number {
  const results = {
    average: (mark + recovery) / 2,
    better: getBetter({ scale, values: [mark, recovery] }),
    latest: recovery,
  };

  const result = results[rule.keep];

  return rule.most === undefined ? result : getWorse({ scale, values: [result, rule.most] });
}

/** A subject's mark for the year, from its terms, attendance where it counts, and recovery. */
export function getSubjectMark({
  attendance,
  grade,
  recovery,
  rule,
  rules,
  scale,
  terms,
}: {
  attendance: AttendanceCount | null;
  grade: string;
  recovery: MarkValue;
  rule: RecoveryRule | null;
  rules: YearRules;
  scale: MarkedScale;
  terms: Partial<Record<string, MarkValue>>;
}): SubjectMark {
  const here = rules.terms
    .map(({ key, weight }) => ({ value: terms[key] ?? null, weight }))
    .filter(({ value }) => value !== ELSEWHERE);

  const given = here.flatMap(({ value, weight }) =>
    value === null ? [] : [{ value: toNumber({ scale, value }), weight }],
  );

  const average = averageOf(given);

  const countsAttendance = ruleFor({ grade, rules: rules.attendance.inMark, stages: rules.stages });

  const missing = here.length - given.length + (countsAttendance && !attendance ? 1 : 0);

  if (average === null) {
    return { missing: Math.max(1, missing), recovered: false, value: null };
  }

  const mark = roundResult({
    scale,
    value: addAttendance({ attendance, grade, rules, scale, value: average }),
  });

  if (!rule || recovery === null || recovery === MISSED || passes({ scale, value: mark })) {
    return { missing, recovered: recovery !== null, value: mark };
  }

  const recovered = recover({ mark, recovery: toNumber({ scale, value: recovery }), rule, scale });
  return { missing, recovered: true, value: roundResult({ scale, value: recovered }) };
}
