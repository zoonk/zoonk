import "server-only";
import { executeSql, prisma, related, sql } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { COURSE_QUESTION_LIMIT } from "../course-search";
import { readCourseBank } from "./course-placement-bank";
import { readPlacementAttempt } from "./placement-attempt-record";

/** A previous curriculum's question writer cannot finish waiting for the rebuilt curriculum. */
export async function recordPlacementPrepared({
  goalId,
  planRunId,
}: {
  goalId: string;
  planRunId: string | null;
}): Promise<void> {
  const plan = await prisma.orm.public.Plan.where({ goalId })
    .select("id")
    .include("goal", (goal) => goal.select("userId"))
    .first();

  if (!plan) {
    return;
  }

  await prisma.transaction(async (tx) => {
    await lockLearner(tx, { lockPlanIds: [plan.id], userId: related(plan.goal).userId });

    const marked = await tx.orm.public.Plan.where({ goalId, runId: planRunId }).updateAndCount({
      placementPreparedAt: new Date(),
    });

    if (!marked) {
      return;
    }

    const goal = await tx.orm.public.Goal.where({ id: goalId }).firstOrThrow();
    const { attempt } = readPlacementAttempt(goal);

    if (!attempt || attempt.search.topics !== null) {
      return;
    }

    const bank = await readCourseBank(goal, tx);

    if (!bank.possible && bank.topics.length > 0) {
      // A test opened before its plan existed, on a course too short for one.
      await executeSql(
        sql`
        UPDATE goals SET details = details #- '{placementTest,attempt}'
        WHERE id=${goalId}::uuid AND details #>> '{placementTest,attempt,id}'=${attempt.id}
        AND details #> '{placementTest,attempt,search,topics}'='null'::jsonb
      `,
        tx,
      );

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

    await executeSql(
      sql`
      UPDATE goals SET details=jsonb_set(details,'{placementTest,attempt,search}',${JSON.stringify(search)}::jsonb)
      WHERE id=${goalId}::uuid AND details #>> '{placementTest,attempt,id}'=${attempt.id}
      AND details #> '{placementTest,attempt,search,topics}'='null'::jsonb
    `,
      tx,
    );
  });
}
