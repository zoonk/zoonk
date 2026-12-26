import { type AttendanceMinimum } from "./place-schema";
import { roundToStep } from "./round-to-step";
import { ruleFor } from "./rule-for";
import { type Source } from "./source-schema";
import { type YearRules } from "./year-schema";

/** What a paper has for somebody who wasn't in the class that day. No code of a place is written this way. */
export const NOT_IN_CLASS = "–";

/** Days, sessions or lessons, whichever this grade takes attendance by. */
export type AttendanceCount = {
  excused: number;
  expected: number;
  late: number;
  leftOut: number;
  unexcused: number;
};

export type AttendanceStanding = {
  canStillMiss: number | null;
  least: number | null;
  share: number | null;
  source: Source | null;
  status: "below" | "close" | "fine" | "plan";
};

type AttendanceRules = Pick<YearRules, "attendance" | "stages">;

/** `taken` counts the rolls this student was on, and `codes` only the marks that aren't "here". */
export function countAttendance({
  codes,
  rules,
  taken,
}: {
  codes: string[];
  rules: AttendanceRules;
  taken: number;
}): AttendanceCount {
  const known = new Map(rules.attendance.codes.map((code) => [code.key, code]));

  const marks = codes.map((key) => {
    const code = known.get(key);

    if (!code) {
      throw new Error(`This year has no attendance code ${key}`);
    }

    return code;
  });

  const count = (meaning: string) =>
    marks.filter((mark) => mark.meaning === meaning && !mark.leftOut).length;

  return {
    excused: count("excused"),
    expected: taken - marks.filter(({ meaning }) => meaning === "not-expected").length,
    late: count("late"),
    leftOut: marks.filter(({ leftOut, meaning }) => leftOut && meaning !== "not-expected").length,
    unexcused: count("unexcused"),
  };
}

export function getAttendanceShare(count: AttendanceCount): number | null {
  const counted = count.expected - count.leftOut;
  return counted > 0 ? (counted - count.excused - count.unexcused) / counted : null;
}

export function findAttendanceMinimum({
  grade,
  rules,
}: {
  grade: string;
  rules: AttendanceRules;
}): AttendanceMinimum | null {
  return ruleFor({ grade, rules: rules.attendance.minimums, stages: rules.stages });
}

function countAllowed({ least, planned }: { least: number; planned: number }): number {
  return roundToStep({ rounding: "down", step: 1, value: planned - planned * least });
}

function getStatus({
  allowed,
  minimum,
  missed,
  planned,
  warnAt,
}: {
  allowed: number;
  minimum: AttendanceMinimum;
  missed: number;
  planned: number;
  warnAt: number;
}): AttendanceStanding["status"] {
  if (missed <= allowed) {
    return missed > allowed * warnAt ? "close" : "fine";
  }

  const { planFrom } = minimum;

  return planFrom !== undefined && missed <= countAllowed({ least: planFrom, planned })
    ? "plan"
    : "below";
}

/**
 * Where a student is against the legal minimum. `planned` is every day, session or lesson expected
 * of them in the whole year, so an early absence isn't read as a failing share.
 */
export function getAttendanceStanding({
  count,
  grade,
  planned,
  rules,
}: {
  count: AttendanceCount;
  grade: string;
  planned: number;
  rules: AttendanceRules;
}): AttendanceStanding {
  const minimum = findAttendanceMinimum({ grade, rules });
  const share = getAttendanceShare(count);

  if (!minimum) {
    return { canStillMiss: null, least: null, share, source: null, status: "fine" };
  }

  const counted = planned - count.leftOut;
  const allowed = countAllowed({ least: minimum.share, planned: counted });
  const missed = count.excused + count.unexcused;

  return {
    canStillMiss: Math.max(0, allowed - missed),
    least: minimum.share,
    share,
    source: minimum.source ?? null,
    status: getStatus({
      allowed,
      minimum,
      missed,
      planned: counted,
      warnAt: rules.attendance.warnAt.share,
    }),
  };
}
