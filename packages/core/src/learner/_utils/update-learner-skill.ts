import { type TransactionClient, prisma } from "@zoonk/db";
import { type GradedAnswer } from "../answer-rating";
import { reviewSkillMemory } from "../fsrs-scheduler";

type SkillAnswer = {
  answer: GradedAnswer;
  /** An answer while learning, not a diagnostic: see `reviewSkillMemory`. */
  learning: boolean;
  reviewedAt: Date;
  skillId: string;
  timeZone: string;
  userId: string;
};

/** Maps merged skills to their survivor and unmerged skills to themselves. */
export async function loadSkillSurvivors(
  skillIds: readonly string[],
  transaction: TransactionClient = prisma,
): Promise<(skillId: string) => string> {
  const survivors = await loadSkillSurvivorMap(skillIds, transaction);
  return (skillId) => survivors.get(skillId) ?? skillId;
}

export async function loadSkillSurvivorMap(
  skillIds: readonly string[],
  transaction: TransactionClient = prisma,
): Promise<Map<string, string>> {
  if (skillIds.length === 0) {
    return new Map();
  }

  const merged = await transaction.skill.findMany({
    select: { id: true, mergedIntoId: true },
    where: { id: { in: [...skillIds] }, mergedIntoId: { not: null } },
  });

  return new Map(merged.map((skill) => [skill.id, skill.mergedIntoId ?? skill.id]));
}

/** Runs inside a learner write, whose lock keeps every other answer out until it commits. */
export async function applyAnswerToLearnerSkill(
  { answer, learning, reviewedAt, skillId, timeZone, userId }: SkillAnswer,
  transaction: TransactionClient,
): Promise<void> {
  await transaction.learnerSkill.createMany({ data: [{ skillId, userId }], skipDuplicates: true });

  const memory = await transaction.learnerSkill.findUniqueOrThrow({
    where: { userSkill: { skillId, userId } },
  });

  const { count } = await transaction.learnerSkill.updateMany({
    data: reviewSkillMemory({ answer, learning, memory, reviewedAt, timeZone }),
    where: { id: memory.id, reps: memory.reps },
  });

  if (count !== 1) {
    throw new Error(`Learner skill ${skillId} changed while this learner's answer was recorded.`);
  }
}
