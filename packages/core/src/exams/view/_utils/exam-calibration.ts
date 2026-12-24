import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";
import { handedInSql } from "../../mocks/_utils/handed-in-mock";
import { type MockResult } from "../../mocks/mock-contract";

const TOTAL = { codecId: "pg/float8@1", nullable: true } as const;

export async function loadExamCalibration({
  goalId,
  transaction,
}: {
  goalId: string;
  transaction: TransactionClient;
}): Promise<Omit<NonNullable<MockResult["calibration"]>, "advice"> | null> {
  const [totals] = await queryRows(
    sql`
    SELECT count(*)::int AS count,
      sum((result #>> '{calibration,blankingGain}')::numeric)::float8 AS "blankingGain",
      sum((result #>> '{calibration,sure,answered}')::numeric)::float8 AS "sureAnswered",
      sum((result #>> '{calibration,sure,right}')::numeric)::float8 AS "sureRight",
      sum((result #>> '{calibration,unsure,answered}')::numeric)::float8 AS "unsureAnswered",
      sum((result #>> '{calibration,unsure,right}')::numeric)::float8 AS "unsureRight"
    FROM mock_exams
    WHERE goal_id = ${goalId}::uuid AND ${handedInSql} AND finished_at IS NOT NULL
      AND jsonb_typeof(result #> '{calibration,blankingGain}') = 'number'
      AND jsonb_typeof(result #> '{calibration,sure,answered}') = 'number'
      AND jsonb_typeof(result #> '{calibration,sure,right}') = 'number'
      AND jsonb_typeof(result #> '{calibration,unsure,answered}') = 'number'
      AND jsonb_typeof(result #> '{calibration,unsure,right}') = 'number'
  `,
    {
      blankingGain: TOTAL,
      count: "pg/int4@1",
      sureAnswered: TOTAL,
      sureRight: TOTAL,
      unsureAnswered: TOTAL,
      unsureRight: TOTAL,
    },
    transaction,
  );

  if (!totals || totals.count === 0) {
    return null;
  }

  return {
    blankingGain: totals.blankingGain ?? 0,
    sure: { answered: totals.sureAnswered ?? 0, right: totals.sureRight ?? 0 },
    unsure: { answered: totals.unsureAnswered ?? 0, right: totals.unsureRight ?? 0 },
  };
}
