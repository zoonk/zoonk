import "server-only";
import { db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";

export type SkillLesson = {
  /** One of a language's course, which is played in its own order. */
  isOfLanguage: boolean;
  lessonId: string;
  skillId: string;
};

/** Everyone's written lessons that teach these skills. Pass them in order, so one page asks once. */
export async function listSkillLessons(skillIds: string[]): Promise<SkillLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links =
    skillIds.length === 0
      ? []
      : await db.query.lessonSkills.findMany({
          columns: { lessonId: true, skillId: true },
          orderBy: { lessonId: "asc" },
          where: {
            lesson: {
              contentStatus: "completed",
              organizationId: { isNull: true },
              visibility: "public",
            },
            skillId: { in: skillIds },
          },
          with: { lesson: { columns: { targetLanguage: true } } },
        });

  return links.map(({ lesson, lessonId, skillId }) => ({
    isOfLanguage: lesson.targetLanguage !== null,
    lessonId,
    skillId,
  }));
}
