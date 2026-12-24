import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { readCurriculumRebuild } from "../../learner/facts/curriculum-rebuild";
import { getNoticeWaitState } from "../notice-wait";

type PlanReadiness = { readingNotice: boolean; ready: boolean };

export async function readPlanReadiness({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<PlanReadiness | null> {
  const [[plan], rebuilding] = await Promise.all([
    queryRows(
      sql`
    SELECT
      COALESCE(build_failed_at IS NULL AND graph -> 'skills' <> '[]'::jsonb, false) AS built,
      'placement'::"PlanSetupTask" = ANY(setup_tasks) AS "owesPlacement",
      notice_wait_until AS "noticeWaitUntil"
    FROM plans WHERE goal_id = ${goalId}::uuid`,
      {
        built: "pg/bool@1",
        noticeWaitUntil: { codecId: "pg/timestamp-date@1", nullable: true },
        owesPlacement: { codecId: "pg/bool@1", nullable: true },
      },
    ),
    readCurriculumRebuild(userId, goalId),
  ]);

  if (!plan) {
    return null;
  }

  const readingNotice =
    getNoticeWaitState({ noticeWaitUntil: plan.noticeWaitUntil, now: new Date() }) === "reading";

  return {
    readingNotice,
    ready: plan.built && !plan.owesPlacement && !readingNotice && !rebuilding,
  };
}
