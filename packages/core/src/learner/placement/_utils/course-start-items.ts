import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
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
      ? await tx
          .update(tables.planItems)
          .set({ completedAt: now, status: "testedOut" })
          .where(
            matching.planItems({
              kind: "lesson",
              plan: { goalId },
              status: "todo",
              ...(exceptIds.length > 0 && { id: { notIn: [...exceptIds] } }),
              AND: [
                { OR: [{ skillId: { isNull: true } }, { skillId: { in: [...ids] } }] },
                {
                  OR: [
                    { skillId: { in: [...ids] } },
                    { lesson: { skills: { skillId: { in: [...ids] } } } },
                  ],
                },
                {
                  OR: [
                    { lessonId: { isNull: true } },
                    ...(kept
                      ? [
                          {
                            lesson: { NOT: { skills: { skillId: { in: [...kept] } } } },
                            skillId: { in: [...ids] },
                          },
                        ]
                      : []),
                    { lesson: { NOT: { skills: { NOT: { skillId: { in: [...ids] } } } } } },
                  ],
                },
              ],
            }),
          )
          .returning({
            chapterId: tables.planItems.chapterId,
            id: tables.planItems.id,
            kind: tables.planItems.kind,
            lessonId: tables.planItems.lessonId,
            lessons: tables.planItems.lessons,
            skillId: tables.planItems.skillId,
          })
      : [];

  return {
    heldUntilTomorrow: false,
    partLessonsSkipped: countLessons(items),
    sharedItemIds: [],
    testedOutPlanItemIds: items.map((item) => item.id),
  };
}
