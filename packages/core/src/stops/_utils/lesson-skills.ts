import "server-only";
import { db } from "@zoonk/db";

export async function loadLessonSkillIds(lessonIds: readonly string[]): Promise<string[]> {
  const rows =
    lessonIds.length > 0
      ? await db.query.lessonSkills.findMany({
          columns: { skillId: true },
          orderBy: { createdAt: "asc" },
          where: { lessonId: { in: [...lessonIds] } },
        })
      : [];

  return [...new Set(rows.map((row) => row.skillId))];
}
