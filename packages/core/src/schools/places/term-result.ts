import { type Scale } from "./place-schema";
import { ruleFor } from "./rule-for";
import { type MarkValue, isMarked, roundResult, toNumber } from "./scale-values";
import { type YearRules } from "./year-schema";

type TermMark = {
  /** The student doesn't owe this one, so it's neither missing nor counted. */
  excused?: boolean;
  value: MarkValue;
  weight: number;
};

export type TermResult = { missing: number; value: number | null };

type Weighted = { value: number; weight: number };

export function averageOf(values: Weighted[]): number | null {
  const total = values.reduce((sum, { weight }) => sum + weight, 0);

  return total > 0
    ? values.reduce((sum, { value, weight }) => sum + value * weight, 0) / total
    : null;
}

/**
 * What these marks add up to on one scale. A missing mark is counted apart and never becomes a zero, and
 * whoever has comments only has no value.
 */
export function addUpMarks({
  marks,
  scale,
}: {
  marks: readonly TermMark[];
  scale: Scale | null;
}): TermResult {
  if (!isMarked(scale)) {
    return { missing: 0, value: null };
  }

  const owed = marks.filter(({ excused }) => !excused);

  const given = owed.flatMap(({ value, weight }) =>
    value === null ? [] : [{ value: toNumber({ scale, value }), weight }],
  );

  const average = averageOf(given);

  return {
    missing: owed.length - given.length,
    value: average === null ? null : roundResult({ scale, value: average }),
  };
}

/** A subject's result in one term from the marks given so far, on the scale of its grade. */
export function getTermResult({
  grade,
  marks,
  rules,
}: {
  grade: string;
  marks: TermMark[];
  rules: Pick<YearRules, "scales" | "stages">;
}): TermResult {
  return addUpMarks({
    marks,
    scale: ruleFor({ grade, rules: rules.scales, stages: rules.stages }),
  });
}
