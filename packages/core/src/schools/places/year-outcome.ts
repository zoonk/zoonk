import { type AttendanceCount, type AttendanceStanding } from "./attendance";
import { type Passing } from "./place-schema";
import { type MarkValue } from "./scale-values";
import { type Source } from "./source-schema";
import { type SubjectMark } from "./subject-mark";

export type SubjectYear = {
  /** This subject's own attendance, where the place counts each class apart. */
  attendance?: AttendanceCount;
  credits?: number;
  key: string;
  /** Nothing until it happens, then the mark, or MISSED. */
  recovery?: MarkValue;
  /** By term key: a mark, nothing while it's owed, or ELSEWHERE. */
  terms: Partial<Record<string, MarkValue>>;
};

/** Which rule decided, with the numbers a screen shows beside it. */
export type Reason = {
  got: number | null;
  key: string | null;
  need: number | null;
  rule:
    | "always"
    | "area"
    | "attendance"
    | "carry"
    | "credits"
    | "missing"
    | "recovery"
    | "subject"
    | "year-average";
  source: Source | null;
};

export type Outcome = "credits" | "failed" | "passed" | "plan" | "recovery" | "waiting";

export type SubjectResult = {
  because: Reason;
  credits: number;
  key: string;
  mark: number | null;
  outcome: Exclude<Outcome, "credits">;
};

export type YearResult = {
  because: Reason[];
  councilMayDecide: boolean;
  credits: number;
  outcome: Outcome;
  subjects: SubjectResult[];
};

export type MarksRule = Extract<Passing, { kind: "marks" }>;
export type Entry = {
  mark: SubjectMark;
  standing: AttendanceStanding | null;
  subject: SubjectYear;
};

export const NO_REASON = { got: null, key: null, need: null, source: null };

export function attendanceReason(standing: AttendanceStanding, key: string | null): Reason {
  return {
    got: standing.share,
    key,
    need: standing.least,
    rule: "attendance",
    source: standing.source,
  };
}
