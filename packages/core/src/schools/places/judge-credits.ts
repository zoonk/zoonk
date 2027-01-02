import { holdForAttendance, judgeGroup } from "./judge-marks";
import { type Passing } from "./place-schema";
import { type MarkedScale, passes, toNumber } from "./scale-values";
import { ELSEWHERE } from "./subject-mark";
import { type Entry, NO_REASON, type YearResult } from "./year-outcome";
import { type YearRules } from "./year-schema";

function countCredits({
  entry,
  parts,
  rules,
  scale,
}: {
  entry: Entry;
  parts: boolean;
  rules: YearRules;
  scale: MarkedScale;
}): number {
  const { mark, subject } = entry;
  const credits = subject.credits ?? 1;

  if (mark.value !== null && passes({ scale, value: mark.value })) {
    return credits;
  }

  const total = rules.terms.reduce((sum, { weight }) => sum + weight, 0);

  const passed = rules.terms
    .filter(({ key }) => {
      const value = subject.terms[key] ?? null;

      return (
        value !== null &&
        value !== ELSEWHERE &&
        passes({ scale, value: toNumber({ scale, value }) })
      );
    })
    .reduce((sum, { weight }) => sum + weight, 0);

  return parts ? (credits * passed) / total : 0;
}

export function judgeCredits({
  entries,
  rule,
  rules,
  scale,
}: {
  entries: Entry[];
  rule: Extract<Passing, { kind: "credits" }>;
  rules: YearRules;
  scale: MarkedScale;
}): YearResult {
  const subjects = entries.map((entry) => {
    const { mark, standing, subject } = entry;
    const credits = mark.missing > 0 ? 0 : countCredits({ entry, parts: rule.parts, rules, scale });

    const judged = judgeGroup({
      group: { entries: [entry], key: subject.key },
      rule: { by: "subject", carry: 0, council: false, kind: "marks", source: rule.source },
      scale,
    });

    return holdForAttendance({
      result: { ...judged, credits, key: subject.key, mark: mark.value },
      standing,
    });
  });

  const credits = subjects.reduce((sum, subject) => sum + subject.credits, 0);
  const waiting = subjects.filter(({ outcome }) => outcome === "waiting");

  return {
    because:
      waiting.length > 0
        ? waiting.map(({ because }) => because)
        : [
            {
              ...NO_REASON,
              got: credits,
              need: rule.graduate ?? null,
              rule: "credits",
              source: rule.source ?? null,
            },
          ],
    councilMayDecide: false,
    credits,
    outcome: waiting.length > 0 ? "waiting" : "credits",
    subjects,
  };
}
