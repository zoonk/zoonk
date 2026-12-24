import "server-only";
import { and, countRows, prisma } from "@zoonk/db";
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
  const [newIdeas, reviews, fixes] = await Promise.all([
    countRows(
      prisma.orm.public.LearnerSkill.where((row) =>
        and(row.createdAt.gte(from), row.createdAt.lt(to), row.reps.gt(0), row.userId.eq(userId)),
      ),
    ),
    prisma.orm.public.LearningEvent.where({
      kind: "review",
      lessonKind: CAPSULE_LEDGER_KIND,
      userId,
    })
      .where((event) => and(event.endedAt.gte(from), event.endedAt.lt(to)))
      .aggregate((aggregate) => ({
        correct: aggregate.sum("correctAnswers"),
        incorrect: aggregate.sum("incorrectAnswers"),
      })),
    countRows(
      prisma.orm.public.Mistake.where(visibleMistakeWhere).where((row) =>
        and(
          row.fixedAt.gte(from),
          row.fixedAt.lt(to),
          row.status.eq("fixed"),
          row.userId.eq(userId),
        ),
      ),
    ),
  ]);

  return { fixes, newIdeas, reviews: (reviews.correct ?? 0) + (reviews.incorrect ?? 0) };
}
