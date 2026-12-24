import "server-only";
import { prisma } from "@zoonk/db";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { CAPSULE_LEDGER_KIND } from "../award-milestones";

export type BuddyDiet = { fixes: number; newIdeas: number; reviews: number };

/** What was studied in one goal: its study times and the skills answered in them. */
type StudyScope = { goalId: string; isStudyTime: (moment: Date) => boolean; skillIds: string[] };

export async function loadBuddyDiet({
  from,
  scope,
  to,
  userId,
}: {
  from: Date;
  /** Without one, everything the learner studied. */
  scope?: StudyScope | null;
  to: Date;
  userId: string;
}): Promise<BuddyDiet> {
  const [newIdeas, reviews, fixed] = await Promise.all([
    prisma.learnerSkill.count({
      where: {
        ...(scope && { skillId: { in: scope.skillIds } }),
        createdAt: { gte: from, lt: to },
        reps: { gt: 0 },
        userId,
      },
    }),
    prisma.learningEvent.aggregate({
      _sum: { correctAnswers: true, incorrectAnswers: true },
      where: {
        ...(scope && { goalId: scope.goalId }),
        endedAt: { gte: from, lt: to },
        kind: "review",
        lessonKind: CAPSULE_LEDGER_KIND,
        userId,
      },
    }),
    prisma.mistake.findMany({
      select: { fixedAt: true },
      where: { ...visibleMistakeWhere, fixedAt: { gte: from, lt: to }, status: "fixed", userId },
    }),
  ]);

  const fixes = scope
    ? fixed.filter(({ fixedAt }) => fixedAt && scope.isStudyTime(fixedAt)).length
    : fixed.length;

  return {
    fixes,
    newIdeas,
    reviews: (reviews._sum.correctAnswers ?? 0) + (reviews._sum.incorrectAnswers ?? 0),
  };
}
