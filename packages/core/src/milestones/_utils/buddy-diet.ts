import "server-only";
import { db, matching, sql, tables } from "@zoonk/db";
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
  const [newIdeas, [reviews], fixed] = await Promise.all([
    db.$count(
      tables.learnerSkills,
      matching.learnerSkills({
        ...(scope && { skillId: { in: [...scope.skillIds] } }),
        createdAt: { gte: from, lt: to },
        reps: { gt: 0 },
        userId,
      }),
    ),
    db
      .select({
        answered: sql<number>`coalesce(sum(${tables.learningEvents.correctAnswers} + ${tables.learningEvents.incorrectAnswers}), 0)::int`,
      })
      .from(tables.learningEvents)
      .where(
        matching.learningEvents({
          ...(scope && { goalId: scope.goalId }),
          endedAt: { gte: from, lt: to },
          kind: "review",
          lessonKind: CAPSULE_LEDGER_KIND,
          userId,
        }),
      ),
    db.query.mistakes.findMany({
      columns: { fixedAt: true },
      where: { ...visibleMistakeWhere, fixedAt: { gte: from, lt: to }, status: "fixed", userId },
    }),
  ]);

  const fixes = scope
    ? fixed.filter(({ fixedAt }) => fixedAt && scope.isStudyTime(fixedAt)).length
    : fixed.length;

  return { fixes, newIdeas, reviews: reviews?.answered ?? 0 };
}
