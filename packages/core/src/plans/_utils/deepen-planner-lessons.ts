import "server-only";
import { db } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type PlanSettings } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";

export async function loadDeepeningPlannerLessons({
  lessons,
  settings,
  userId,
}: {
  lessons: PlannerLesson[];
  settings: PlanSettings;
  userId: string;
}): Promise<PlannerLesson[]> {
  const { deepenings } = settings;

  if (!deepenings?.length) {
    return lessons;
  }

  const targets = new Map(
    deepenings.flatMap(({ lessonIds, skillId }) => lessonIds.map((id) => [id, skillId] as const)),
  );

  const rows =
    targets.size > 0
      ? await db.query.lessons.findMany({
          columns: { estimatedMinutes: true, id: true, title: true },
          orderBy: { id: "asc" },
          where: {
            ...libraryRowsVisibleTo(userId),
            id: { in: [...targets.keys()] },
            setAsideAt: { isNull: true },
          },
        })
      : [];

  return [
    ...lessons.filter((lesson) => !targets.has(lesson.lessonId)),
    ...rows.flatMap((row): PlannerLesson[] => {
      const skillId = targets.get(row.id);

      return skillId
        ? [
            {
              chapterId: null,
              lessonId: row.id,
              minutes: row.estimatedMinutes,
              skillIds: [skillId],
              title: row.title,
            },
          ]
        : [];
    }),
  ];
}
