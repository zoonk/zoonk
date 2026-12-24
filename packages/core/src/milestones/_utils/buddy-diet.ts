import "server-only";
import { db, matching, sql, tables } from "@zoonk/db";
import { visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { CAPSULE_LEDGER_KIND } from "../award-milestones";

export type BuddyDiet = { fixes: number; newIdeas: number; reviews: number };

export async function loadBuddyDiet({
  from,
  to,
  userId,
}: {
  from: Date;
  to: Date;
  userId: string;
}): Promise<BuddyDiet> {
  const [newIdeas, [reviews], fixes] = await Promise.all([
    db.$count(
      tables.learnerSkills,
      matching.learnerSkills({ createdAt: { gte: from, lt: to }, reps: { gt: 0 }, userId }),
    ),
    db
      .select({
        answered: sql<number>`coalesce(sum(${tables.learningEvents.correctAnswers} + ${tables.learningEvents.incorrectAnswers}), 0)::int`,
      })
      .from(tables.learningEvents)
      .where(
        matching.learningEvents({
          endedAt: { gte: from, lt: to },
          kind: "review",
          lessonKind: CAPSULE_LEDGER_KIND,
          userId,
        }),
      ),
    db.$count(
      tables.mistakes,
      matching.mistakes({
        ...visibleMistakeWhere,
        fixedAt: { gte: from, lt: to },
        status: "fixed",
        userId,
      }),
    ),
  ]);

  return { fixes, newIdeas, reviews: reviews?.answered ?? 0 };
}
