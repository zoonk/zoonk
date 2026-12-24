import "server-only";
import { prisma } from "@zoonk/db";
import { readTestOutChange } from "../../../plans/_utils/read-test-out-change";
import { levelTestReceipt } from "../../../plans/_utils/test-out-receipt";
import { type LevelTestResult } from "../level-test-contract";

export async function withLevelTestChange(goalId: string, result: LevelTestResult) {
  const [change, item] = await Promise.all([
    result.lessonsSkipped
      ? readTestOutChange({ goalId, receipt: levelTestReceipt(result.attemptId) })
      : null,
    prisma.orm.public.PlanItem.where({ kind: "lesson", status: "todo" })
      .where((row) => row.plan.some({ goalId }))
      .orderBy([(row) => row.position.asc(), (row) => row.id.asc()])
      .select("id")
      .include("lesson", (lesson) => lesson.select("id", "title"))
      .first(),
  ]);

  return {
    ...result,
    changeId: change?.id ?? null,
    ...(item?.lesson && { nextLesson: item.lesson }),
  };
}
