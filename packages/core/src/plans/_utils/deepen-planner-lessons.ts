import "server-only";
import { and, prisma } from "@zoonk/db";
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
      ? await prisma.orm.public.Lesson.where(libraryRowsVisibleTo(userId))
          .where((row) => and(row.id.in([...targets.keys()]), row.setAsideAt.isNull()))
          .orderBy((row) => row.id.asc())
          .select("estimatedMinutes", "id", "title")
          .all()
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
