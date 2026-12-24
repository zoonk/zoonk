import "server-only";
import { type BankCandidate, readTestCandidates } from "../../library/items/practice-bank";
import { STAGES, isOldEnough } from "../work/old-enough";
import { pickStage } from "../work/practice-to-give";

/** The questions of each skill a class can be asked: its own age's, or an easier age's when there's none. */
export async function listCandidates({
  age,
  examBlueprintId = null,
  isExam = examBlueprintId !== null,
  skillIds,
}: {
  age: number;
  /** An official exam whose own questions may be asked too. */
  examBlueprintId?: string | null;
  isExam?: boolean;
  skillIds: readonly string[];
}): Promise<BankCandidate[]> {
  const candidates = await readTestCandidates({
    examBlueprintId,
    isExam,
    skillIds,
    stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
  });

  const bySkill = Map.groupBy(candidates, ({ skillId }) => skillId);

  return skillIds.flatMap((skillId) =>
    pickStage({ age, candidates: bySkill.get(skillId) ?? [], skillId }),
  );
}
