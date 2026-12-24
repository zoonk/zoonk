import "server-only";
import { type TransactionClient, and, or } from "@zoonk/db";
import { countLessons } from "../../../plans/_utils/stand-in-lessons";

export async function applyCourseStart({
  goalId,
  now,
  startedPastSkillIds,
  tx,
  exceptIds = [],
  lineSkillIds,
}: {
  goalId: string;
  now: Date;
  startedPastSkillIds: readonly string[];
  tx: TransactionClient;
  lineSkillIds?: readonly string[];
  exceptIds?: readonly string[];
}) {
  const ids = [...startedPastSkillIds];

  const started = new Set(ids);
  const kept = lineSkillIds?.filter((id) => !started.has(id));

  const items =
    ids.length > 0
      ? await tx.orm.public.PlanItem.where({ kind: "lesson", status: "todo" })
          .where((item) =>
            and(
              item.plan.some({ goalId }),
              item.id.notIn([...exceptIds]),
              or(item.skillId.isNull(), item.skillId.in(ids)),
              or(
                item.skillId.in(ids),
                item.lesson.some((lesson) => lesson.skills.some((tag) => tag.skillId.in(ids))),
              ),
              or(
                item.lessonId.isNull(),
                ...(kept
                  ? [
                      and(
                        item.lesson.some((lesson) =>
                          lesson.skills.none((tag) => tag.skillId.in(kept)),
                        ),
                        item.skillId.in(ids),
                      ),
                    ]
                  : []),
                item.lesson.some((lesson) => lesson.skills.every((tag) => tag.skillId.in(ids))),
              ),
            ),
          )
          .select("chapterId", "id", "kind", "lessonId", "lessons", "skillId")
          .updateAll({ completedAt: now, status: "testedOut" })
      : [];

  return {
    heldUntilTomorrow: false,
    partLessonsSkipped: countLessons(items),
    sharedItemIds: [],
    testedOutPlanItemIds: items.map((item) => item.id),
  };
}
