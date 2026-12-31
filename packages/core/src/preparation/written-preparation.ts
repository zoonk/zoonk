import { type WrittenSample } from "../learner/facts/written-samples";

const RECENT_ANSWERS = 3;

const LEVEL_SHARES = { complete: 1, missing: 0, partial: 1 / 3, strong: 2 / 3 } as const;

type GradedAnswer = { answeredAt: Date; share: number };

/** A written test, with the graded answers the learner gave to each of its questions, newest first. */
export type WrittenTest = {
  /** Counts for it as its topics' importance does where the notice splits no score. */
  importance: number;
  section: string;
  tasks: readonly { answers: readonly GradedAnswer[]; points: number }[];
};

function average(values: readonly number[]): number {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

/** The share of its points an answer earned, the low end of a range the grader gave. */
export function getWrittenShare(grade: WrittenSample["answer"]["grade"]): number {
  if (grade.zeroReason) {
    return 0;
  }

  return grade.kind === "points"
    ? grade.total.low / grade.max
    : average(grade.criteria.map(({ level }) => LEVEL_SHARES[level]));
}

/**
 * How ready a learner is for a written test: the share of its points their latest answers earn. No
 * lesson teaches it, so only writing moves it, and a question they never tried earns nothing.
 */
export function getWrittenPreparation({
  asOf,
  tasks,
}: Pick<WrittenTest, "tasks"> & { asOf: Date }): number {
  const total = tasks.reduce((sum, { points }) => sum + points, 0);

  const earned = tasks.reduce((sum, { answers, points }) => {
    const known = answers.filter(({ answeredAt }) => answeredAt <= asOf);
    return sum + points * average(known.slice(0, RECENT_ANSWERS).map(({ share }) => share));
  }, 0);

  return total > 0 ? earned / total : 0;
}
