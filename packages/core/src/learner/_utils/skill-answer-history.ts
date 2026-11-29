import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";

const RECENT_SKILL_ANSWERS = 10;

export async function loadSkillHistory({
  skillId,
  transaction,
  userId,
}: {
  skillId: string | null;
  transaction: TransactionClient;
  userId: string;
}) {
  if (!skillId) {
    return { before: null, recent: { correct: 0, total: 0 } };
  }

  const before = await transaction.learnerSkill.findUnique({
    where: { userSkill: { skillId, userId } },
  });

  const answers = await transaction.attempt.findMany({
    orderBy: { answeredAt: "desc" },
    select: { isCorrect: true },
    take: RECENT_SKILL_ANSWERS,
    where: { OR: [{ evidence: { not: null } }, NOT_MISTAKE_PRACTICE], skillId, userId },
  });

  return {
    before,
    recent: { correct: answers.filter((answer) => answer.isCorrect).length, total: answers.length },
  };
}
