import { SCORING_JUDGE_MODEL_ID, SCORING_JUDGE_VERSION } from "./judge";
import { type CategoryScore, type EvalResult, type ScoreStep } from "./types";

const STEP_WEIGHTS = { majorErrors: 3, minorErrors: 2, potentialImprovements: 1 } as const;

/** The text judges whose scores carry a version; the image judge and tasks' own judges don't. */
const TEXT_JUDGES = new Set([SCORING_JUDGE_MODEL_ID, "openai/gpt-6.2-astra", "openai/gpt-6-astra"]);

type Scored = Pick<
  EvalResult,
  | "categoryScores"
  | "classification"
  | "imageReview"
  | "judge"
  | "listeningReview"
  | "score"
  | "steps"
>;

export function hasValidScore({
  classification,
  imageReview,
  listeningReview,
}: Pick<EvalResult, "classification" | "imageReview" | "listeningReview">): boolean {
  return !classification?.labelOnly && !imageReview && !listeningReview;
}

export function fromOlderJudge({
  categoryScores,
  judge,
  score,
  steps,
}: Pick<Scored, "categoryScores" | "judge" | "score" | "steps">): boolean {
  if (judge) {
    return TEXT_JUDGES.has(judge.modelId) && judge.version !== SCORING_JUDGE_VERSION;
  }

  return score === undefined && Boolean(categoryScores?.length || steps?.length);
}

/**
 * The results whose scores can be averaged: an older judge version scored on another scale, so
 * once a model has scores from the current judge, its older judge scores are left out.
 */
export function comparableScores<T extends Scored>(results: T[]): T[] {
  const valid = results.filter((result) => hasValidScore(result));

  return valid.some((result) => result.judge?.version === SCORING_JUDGE_VERSION)
    ? valid.filter((result) => !fromOlderJudge(result))
    : valid;
}

/** Results saved before scores were saved get theirs from the steps and categories they kept. */
export function calculateScore({
  categoryScores,
  score,
  steps = [],
}: {
  categoryScores?: CategoryScore[];
  score?: number;
  steps?: ScoreStep[];
}): number {
  if (score !== undefined) {
    return score;
  }

  if (categoryScores && categoryScores.length > 0) {
    const weightedTotal = categoryScores.reduce(
      (total, category) => total + category.score * category.weight,
      0,
    );

    const totalWeight = categoryScores.reduce((total, category) => total + category.weight, 0);

    return weightedTotal / totalWeight;
  }

  const weightedTotal = steps.reduce(
    (total, step) => total + step.score * STEP_WEIGHTS[step.kind],
    0,
  );

  const totalWeight = steps.reduce((total, step) => total + STEP_WEIGHTS[step.kind], 0);

  return weightedTotal / totalWeight;
}
