import "server-only";
import { type TransactionClient, and } from "@zoonk/db";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";
import { type StopBlockData } from "../../stops/_utils/stop-block-plan";
import { toBlockPayload } from "../block-payload";
import { type StudySessionRow } from "./study-session-access";

/** The next lesson left among these plan items; null when none can start. */
export async function findTargetLesson({
  areaId,
  planItemIds,
  record,
  tx,
}: {
  areaId: string | null;
  planItemIds: string[];
  record: StudySessionRow;
  tx: TransactionClient;
}): Promise<StopBlockData | null> {
  const item = await tx.orm.public.PlanItem.where((row) =>
    and(
      row.id.in(planItemIds),
      row.kind.in([...LEARN_KINDS]),
      row.lesson.some(startableLessonWhere(record.userId)),
      row.plan.some((plan) => plan.goalId.eq(record.goalId ?? "")),
      row.status.eq("todo"),
    ),
  )
    .orderBy((row) => row.position.asc())
    .include("lesson", (lessonRow) =>
      lessonRow.include("skills", (skills) => skills.select("skillId")),
    )
    .first();

  const lesson = item?.lesson;

  if (!item || !lesson) {
    return null;
  }

  return {
    canDo: null,
    estimatedMinutes: lesson.estimatedMinutes ?? DEFAULT_LESSON_MINUTES,
    kind: "learn",
    lessonId: lesson.id,
    payload: toBlockPayload({
      areaId,
      chapterId: item.chapterId,
      planItemId: item.id,
      skillIds: lesson.skills.map(({ skillId }) => skillId),
      title: lesson.title,
    }),
  };
}
