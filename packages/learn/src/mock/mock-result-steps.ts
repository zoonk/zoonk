export type MockResultPart = "answers" | "essays" | "plan" | "score" | "speaking";

const ORDER: readonly MockResultPart[] = ["score", "answers", "essays", "speaking", "plan"];

/** A wide screen draws these beside the steps or within the score, so only a phone steps through them. */
const BESIDE: readonly MockResultPart[] = ["answers", "plan"];

/** Drawn within the score on a wide screen, so the aside doesn't hold them. */
const IN_SCORE: ReadonlySet<MockResultPart> = new Set(["answers"]);

export function getResultSteps(
  has: Readonly<Record<MockResultPart, boolean>>,
): { beside: boolean; part: MockResultPart }[] {
  return ORDER.filter((part) => has[part]).map((part) => ({ beside: BESIDE.includes(part), part }));
}

export function getResultAsideParts(
  has: Readonly<Record<MockResultPart, boolean>>,
): MockResultPart[] {
  return BESIDE.filter((part) => has[part] && !IN_SCORE.has(part));
}
