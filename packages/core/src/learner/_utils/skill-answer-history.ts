import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";

const RECENT_SKILL_ANSWERS = 10;

export async function loadRecentSkillAnswers({
  excludeAttemptId,
  skillId,
  transaction,
  userId,
}: {
  excludeAttemptId?: string;
  skillId: string | null;
  transaction: TransactionClient;
  userId: string;
}) {
  if (!skillId) {
    return { correct: 0, total: 0 };
  }

  const answers = await transaction.attempt.findMany({
    orderBy: { answeredAt: "desc" },
    select: { isCorrect: true },
    take: RECENT_SKILL_ANSWERS,
    where: {
      OR: [{ evidence: { not: null } }, NOT_MISTAKE_PRACTICE],
      skillId,
      userId,
      ...(excludeAttemptId && { id: { not: excludeAttemptId } }),
    },
  });

  return { correct: answers.filter((answer) => answer.isCorrect).length, total: answers.length };
}

export async function loadSkillHistory({
  skillId,
  transaction,
  userId,
}: {
  skillId: string | null;
  transaction: TransactionClient;
  userId: string;
}) {
  const [before, recent] = await Promise.all([
    skillId
      ? transaction.learnerSkill.findUnique({ where: { userSkill: { skillId, userId } } })
      : null,
    loadRecentSkillAnswers({ skillId, transaction, userId }),
  ]);

  return { before, recent };
}
