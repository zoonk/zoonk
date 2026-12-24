import "server-only";
import { prisma } from "@zoonk/db";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { CAPSULE_LEDGER_KIND } from "../award-milestones";

export type BuddyDiet = { fixes: number; newIdeas: number; reviews: number };

/** A goal with the skills of its plan counts only what was studied in it; without one, everything. */
export async function loadBuddyDiet({
  from,
  goal,
  to,
  userId,
}: {
  from: Date;
  goal?: { id: string; skillIds: string[] } | null;
  to: Date;
  userId: string;
}): Promise<BuddyDiet> {
  const skill = goal && { skillId: { in: goal.skillIds } };

  const [newIdeas, reviews, fixes] = await Promise.all([
    prisma.learnerSkill.count({
      where: { ...skill, createdAt: { gte: from, lt: to }, reps: { gt: 0 }, userId },
    }),
    prisma.learningEvent.aggregate({
      _sum: { correctAnswers: true, incorrectAnswers: true },
      where: {
        ...(goal && { goalId: goal.id }),
        endedAt: { gte: from, lt: to },
        kind: "review",
        lessonKind: CAPSULE_LEDGER_KIND,
        userId,
      },
    }),
    prisma.mistake.count({
      where: {
        ...visibleMistakeWhere,
        ...skill,
        fixedAt: { gte: from, lt: to },
        status: "fixed",
        userId,
      },
    }),
  ]);

  return {
    fixes,
    newIdeas,
    reviews: (reviews._sum.correctAnswers ?? 0) + (reviews._sum.incorrectAnswers ?? 0),
  };
}
