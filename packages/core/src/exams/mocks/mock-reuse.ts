import { interleave } from "@zoonk/utils/interleave";
import { type MockCandidate } from "./mock-plan";

function interleaveBySkill(candidates: readonly MockCandidate[]): MockCandidate[] {
  return interleave([...Map.groupBy(candidates, (candidate) => candidate.skillId).values()]);
}

export function orderNewFirst(candidates: readonly MockCandidate[]): MockCandidate[] {
  return [
    ...interleaveBySkill(
      candidates.filter((candidate) => !candidate.answered && candidate.lastMockUse === undefined),
    ),
    ...candidates
      .filter((candidate) => candidate.answered || candidate.lastMockUse !== undefined)
      .toSorted((a, b) => (a.lastMockUse ?? 0) - (b.lastMockUse ?? 0)),
  ];
}
