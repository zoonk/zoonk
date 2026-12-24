import {
  type AttendanceCount,
  type AttendanceStanding,
  findAttendanceMinimum,
  getAttendanceStanding,
} from "./attendance";
import { judgeCredits } from "./judge-credits";
import { judgeMarks } from "./judge-marks";
import { type AttendanceMinimum, type Passing } from "./place-schema";
import { ruleFor } from "./rule-for";
import { type MarkedScale, isMarked } from "./scale-values";
import { getSubjectMark } from "./subject-mark";
import {
  type Entry,
  NO_REASON,
  type SubjectYear,
  type YearResult,
  attendanceReason,
} from "./year-outcome";
import { type YearRules } from "./year-schema";

type Student = {
  attendance: AttendanceCount | null;
  grade: string;
  rules: YearRules;
  subjects: SubjectYear[];
};

function stand({
  count,
  grade,
  rules,
}: {
  count: AttendanceCount | null;
  grade: string;
  rules: YearRules;
}): AttendanceStanding | null {
  return count && getAttendanceStanding({ count, grade, planned: count.expected, rules });
}

function listEntries({
  attendance,
  grade,
  minimum,
  passing,
  rules,
  scale,
  subjects,
}: Student & { minimum: AttendanceMinimum | null; passing: Passing; scale: MarkedScale }): Entry[] {
  return subjects.map((subject) => {
    const count = subject.attendance ?? attendance;

    return {
      mark: getSubjectMark({
        attendance: count,
        grade,
        recovery: subject.recovery ?? null,
        rule: passing.kind === "marks" ? (passing.recovery ?? null) : null,
        rules,
        scale,
        terms: subject.terms,
      }),
      standing: minimum?.over === "subject" ? stand({ count, grade, rules }) : null,
      subject,
    };
  });
}

function judge({
  entries,
  passing,
  rules,
  scale,
}: {
  entries: Entry[];
  passing: Passing;
  rules: YearRules;
  scale: MarkedScale | null;
}): YearResult {
  if (passing.kind === "always" || !scale) {
    const because = { ...NO_REASON, rule: "always", source: passing.source ?? null } as const;

    return {
      because: [because],
      councilMayDecide: false,
      credits: 0,
      outcome: "passed",
      subjects: entries.map(({ mark, subject }) => ({
        because: { ...because, key: subject.key },
        credits: 0,
        key: subject.key,
        mark: mark.value,
        outcome: "passed",
      })),
    };
  }

  return passing.kind === "credits"
    ? judgeCredits({ entries, rule: passing, rules, scale })
    : judgeMarks({ entries, rule: passing, rules, scale });
}

function judgeYearAttendance({
  result,
  standing,
}: {
  result: YearResult;
  standing: AttendanceStanding | null;
}): YearResult {
  if (standing?.status === "below") {
    return {
      ...result,
      because: [attendanceReason(standing, null)],
      councilMayDecide: false,
      credits: 0,
      outcome: "failed",
    };
  }

  return standing?.status === "plan" && result.outcome === "passed"
    ? { ...result, because: [attendanceReason(standing, null)], outcome: "plan" }
    : result;
}

/**
 * How a student ends the year, and which rule decided. `attendance` is the year's final count, and
 * nothing is decided without it where the law asks for one. It suggests: a person closes the year.
 */
export function getYearResult({ attendance, grade, rules, subjects }: Student): YearResult {
  const { stages } = rules;
  const isBySkill = ruleFor({ grade, rules: rules.reportCard.bySkill, stages }) !== null;

  // Nothing adds up where each skill has its level, so no rule holds anybody back. Who repeats is for the office.
  const passing = isBySkill
    ? ({ kind: "always" } as const)
    : ruleFor({ grade, rules: rules.passing, stages });

  const scale = ruleFor({ grade, rules: rules.scales, stages: rules.stages });
  const found = findAttendanceMinimum({ grade, rules });
  const minimum = found?.decides ? found : null;

  if (!passing) {
    throw new Error(`This year has no grade ${grade}`);
  }

  if (minimum && !attendance && subjects.some((subject) => !subject.attendance)) {
    const because = {
      ...NO_REASON,
      need: minimum.share,
      rule: "missing",
      source: minimum.source ?? null,
    } as const;

    return {
      because: [because],
      councilMayDecide: false,
      credits: 0,
      outcome: "waiting",
      subjects: [],
    };
  }

  const marked = isMarked(scale) ? scale : null;

  const entries = marked
    ? listEntries({ attendance, grade, minimum, passing, rules, scale: marked, subjects })
    : [];

  return judgeYearAttendance({
    result: judge({ entries, passing, rules, scale: marked }),
    standing: minimum?.over === "year" ? stand({ count: attendance, grade, rules }) : null,
  });
}
