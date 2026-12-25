import "server-only";
import { type TransactionClient } from "@zoonk/db";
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
  const item = await tx.query.planItems.findFirst({
    orderBy: { position: "asc" },
    where: {
      id: { in: [...planItemIds] },
      kind: { in: [...LEARN_KINDS] },
      lesson: startableLessonWhere(record.userId),
      plan: { goalId: record.goalId ?? "" },
      status: "todo",
    },
    with: { lesson: { with: { skills: { columns: { skillId: true } } } } },
  });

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
