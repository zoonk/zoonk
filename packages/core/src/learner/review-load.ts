import { type SkillMemory, getSkillRetrievability } from "./fsrs-scheduler";

export const MINUTES_PER_REVIEW = 0.75;

export type ReviewCandidate = { skillId: string; memory: SkillMemory };

function isDueBy(candidate: ReviewCandidate, until: Date): boolean {
  return candidate.memory.due !== null && candidate.memory.due < until;
}

function compareReviewPriority({
  a,
  b,
  until,
}: {
  a: ReviewCandidate;
  b: ReviewCandidate;
  until: Date;
}): number {
  const recallA = getSkillRetrievability({ memory: a.memory, now: until }) ?? 0;
  const recallB = getSkillRetrievability({ memory: b.memory, now: until }) ?? 0;

  if (recallA !== recallB) {
    return recallA - recallB;
  }

  return (a.memory.due?.getTime() ?? 0) - (b.memory.due?.getTime() ?? 0);
}

/** Never exceeds cap; until is normally the end of the learner-local day. */
export function selectDueReviews({
  candidates,
  cap,
  until,
}: {
  candidates: readonly ReviewCandidate[];
  cap: number;
  until: Date;
}): ReviewCandidate[] {
  return candidates
    .filter((candidate) => isDueBy(candidate, until))
    .toSorted((a, b) => compareReviewPriority({ a, b, until }))
    .slice(0, cap);
}
