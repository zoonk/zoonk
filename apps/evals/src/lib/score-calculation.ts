import { type CategoryScore, type EvalResult, type ScoreStep } from "./types";

const STEP_WEIGHTS = { majorErrors: 3, minorErrors: 2, potentialImprovements: 1 } as const;

type Scored = Pick<
  EvalResult,
  "categoryScores" | "classification" | "imageReview" | "listeningReview" | "score" | "steps"
>;

export function hasValidScore({
  categoryScores,
  classification,
  imageReview,
  listeningReview,
  score,
  steps,
}: Scored): boolean {
  const scored = score !== undefined || Boolean(categoryScores?.length || steps?.length);
  return scored && !classification?.labelOnly && !imageReview && !listeningReview;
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
