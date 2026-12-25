export type MockResultPart = "answers" | "essays" | "plan" | "score" | "speaking";

const ORDER: readonly MockResultPart[] = ["score", "answers", "essays", "speaking", "plan"];

/** A wide screen draws these beside the steps or within the score, so only a phone steps through them. */
const BESIDE: ReadonlySet<MockResultPart> = new Set(["answers", "plan"]);

export function getResultSteps(
  has: Readonly<Record<MockResultPart, boolean>>,
): { beside: boolean; part: MockResultPart }[] {
  return ORDER.filter((part) => has[part]).map((part) => ({ beside: BESIDE.has(part), part }));
}
