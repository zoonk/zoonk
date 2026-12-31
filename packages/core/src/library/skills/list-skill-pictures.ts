import "server-only";
import { db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadFirstPictures } from "../lessons/first-pictures";

/** What stands for each skill, by its id: a lesson of everyone's that teaches it. Pass them in order, so one page asks once. */
export async function listSkillPictures(
  skillIds: string[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links =
    skillIds.length === 0
      ? []
      : await db.query.lessonSkills.findMany({
          columns: { lessonId: true, skillId: true },
          where: {
            lesson: {
              contentStatus: "completed",
              organizationId: { isNull: true },
              visibility: "public",
            },
            skillId: { in: skillIds },
          },
        });

  return loadFirstPictures(links.map(({ lessonId, skillId }) => ({ id: skillId, lessonId })));
}
