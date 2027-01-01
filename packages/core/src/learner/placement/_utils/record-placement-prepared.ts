import "server-only";
import { db, foundRow, matching, sameAs, sql, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { COURSE_QUESTION_LIMIT } from "../course-search";
import { readCourseBank } from "./course-placement-bank";
import { readPlacementAttempt } from "./placement-attempt-record";

export async function isPlacementPrepared(goalId: string): Promise<boolean> {
  const plan = await db.query.plans.findFirst({
    columns: { placementPreparedAt: true },
    where: { goalId },
  });

  return Boolean(plan?.placementPreparedAt);
}

/** A previous curriculum's question writer cannot finish waiting for the rebuilt curriculum. */
export async function recordPlacementPrepared({
  goalId,
  planRunId,
}: {
  goalId: string;
  planRunId: string | null;
}): Promise<void> {
  const plan = await db.query.plans.findFirst({
    columns: { id: true },
    where: { goalId },
    with: { goal: { columns: { userId: true } } },
  });

  if (!plan) {
    return;
  }

  await db.transaction(async (tx) => {
    await lockLearner(tx, { lockPlanIds: [plan.id], userId: plan.goal.userId });

    const marked = await tx
      .update(tables.plans)
      .set({ placementPreparedAt: new Date() })
      .where(matching.plans({ goalId, runId: sameAs(planRunId) }));

    if (!marked.rowCount) {
      return;
    }

    const goal = foundRow(await tx.query.goals.findFirst({ where: { id: goalId } }));
    const { attempt } = readPlacementAttempt(goal);

    if (!attempt || attempt.search.topics !== null) {
      return;
    }

    const bank = await readCourseBank(goal, tx);

    if (!bank.possible && bank.topics.length > 0) {
      // A test opened before its plan existed, on a course too short for one.
      await tx.execute(sql`
        UPDATE goals SET details = details #- '{placementTest,attempt}'
        WHERE id=${goalId}::uuid AND details #>> '{placementTest,attempt,id}'=${attempt.id}
        AND details #> '{placementTest,attempt,search,topics}'='null'::jsonb
      `);

      return;
    }

    if (!bank.ready && bank.topics.length === 0) {
      return;
    }

    const search = bank.ready
      ? {
          ...attempt.search,
          questions: Math.min(COURSE_QUESTION_LIMIT, bank.topics.length * 2),
          topics: bank.topics,
        }
      : { ...attempt.search, failed: true };

    await tx.execute(sql`
      UPDATE goals SET details=jsonb_set(details,'{placementTest,attempt,search}',${JSON.stringify(search)}::jsonb)
      WHERE id=${goalId}::uuid AND details #>> '{placementTest,attempt,id}'=${attempt.id}
      AND details #> '{placementTest,attempt,search,topics}'='null'::jsonb
    `);
  });
}
