import { type AttendanceStanding } from "./attendance";
import { type MarkedScale, getPassMark, passes, roundResult } from "./scale-values";
import { averageOf } from "./term-result";
import {
  type Entry,
  type MarksRule,
  NO_REASON,
  type Outcome,
  type Reason,
  type SubjectResult,
  type YearResult,
  attendanceReason,
} from "./year-outcome";
import { type YearRules } from "./year-schema";

type Group = { entries: Entry[]; key: string };

const GROUP_RULE = { area: "area", subject: "subject", year: "year-average" } as const;

function groupEntries({
  by,
  entries,
  rules,
}: {
  by: MarksRule["by"];
  entries: Entry[];
  rules: YearRules;
}): Group[] {
  const areas = new Map(rules.subjects.map(({ area, key }) => [key, area]));

  const keyOf = ({ subject }: Entry) =>
    ({ area: areas.get(subject.key) ?? subject.key, subject: subject.key, year: "year" })[by];

  return [...Map.groupBy(entries, keyOf)].map(([key, members]) => ({ entries: members, key }));
}

export function judgeGroup({
  group,
  rule,
  scale,
}: {
  group: Group;
  rule: MarksRule;
  scale: MarkedScale;
}): Pick<SubjectResult, "because" | "outcome"> {
  const key = rule.by === "year" ? null : group.key;
  const source = rule.source ?? scale.source ?? null;
  const need = getPassMark(scale);
  const marks = group.entries.map(({ mark }) => mark);

  if (marks.some(({ missing }) => missing > 0)) {
    return { because: { ...NO_REASON, key, rule: "missing" }, outcome: "waiting" };
  }

  const average = averageOf(marks.map(({ value }) => ({ value: value ?? 0, weight: 1 }))) ?? 0;
  const got = roundResult({ scale, value: average });
  const because: Reason = { got, key, need, rule: GROUP_RULE[rule.by], source };
  const low = marks.filter(({ value }) => value !== null && !passes({ scale, value }));

  if (passes({ scale, value: got })) {
    return { because, outcome: "passed" };
  }

  return rule.recovery && low.some(({ recovered }) => !recovered)
    ? {
        because: { ...because, rule: "recovery", source: rule.recovery.source ?? source },
        outcome: "recovery",
      }
    : { because, outcome: "failed" };
}

export function holdForAttendance({
  result,
  standing,
}: {
  result: SubjectResult;
  standing: AttendanceStanding | null;
}): SubjectResult {
  const isHeld =
    standing?.status === "below" || (standing?.status === "plan" && result.outcome === "passed");

  return standing && isHeld
    ? {
        ...result,
        because: attendanceReason(standing, result.key),
        credits: 0,
        outcome: standing.status === "below" ? "failed" : "plan",
      }
    : result;
}

function judgeSubjects({
  entries,
  rule,
  rules,
  scale,
}: {
  entries: Entry[];
  rule: MarksRule;
  rules: YearRules;
  scale: MarkedScale;
}): SubjectResult[] {
  return groupEntries({ by: rule.by, entries, rules }).flatMap((group) => {
    const judged = judgeGroup({ group, rule, scale });

    return group.entries.map(({ mark, standing, subject }) =>
      holdForAttendance({
        result: { ...judged, credits: 0, key: subject.key, mark: mark.value },
        standing,
      }),
    );
  });
}

/** Each subject they didn't pass themselves, which one average can hide or stand for. */
function countFailed({
  scale,
  subjects,
}: {
  scale: MarkedScale;
  subjects: SubjectResult[];
}): number {
  return subjects.filter(
    ({ because, mark, outcome }) =>
      outcome === "failed" &&
      (because.rule === "attendance" || mark === null || !passes({ scale, value: mark })),
  ).length;
}

function uniqueReasons(subjects: SubjectResult[]): Reason[] {
  const reasons = subjects.map(({ because }) => because);
  return [...new Map(reasons.map((reason) => [`${reason.rule}:${reason.key}`, reason])).values()];
}

export function judgeMarks({
  entries,
  rule,
  rules,
  scale,
}: {
  entries: Entry[];
  rule: MarksRule;
  rules: YearRules;
  scale: MarkedScale;
}): YearResult {
  const subjects = judgeSubjects({ entries, rule, rules, scale });

  const find = (outcome: Outcome) =>
    uniqueReasons(subjects.filter((subject) => subject.outcome === outcome));

  const failed = find("failed");
  const base = { councilMayDecide: false, credits: 0, subjects };
  const open = (["waiting", "recovery"] as const).find((outcome) => find(outcome).length > 0);

  if (open) {
    const councilMayDecide = open === "recovery" && rule.council;
    return { ...base, because: find(open), councilMayDecide, outcome: open };
  }

  if (countFailed({ scale, subjects }) > rule.carry) {
    const councilMayDecide = rule.council && failed.every((reason) => reason.rule !== "attendance");
    return { ...base, because: failed, councilMayDecide, outcome: "failed" };
  }

  if (find("plan").length > 0) {
    return { ...base, because: find("plan"), outcome: "plan" };
  }

  return failed.length > 0
    ? {
        ...base,
        because: failed.map((reason) => ({ ...reason, rule: "carry" })),
        outcome: "passed",
      }
    : { ...base, because: find("passed"), outcome: "passed" };
}
