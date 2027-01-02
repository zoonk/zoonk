import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadFirstPictures } from "../lessons/first-pictures";
import { listSkillLessons } from "./list-skill-lessons";

/** What stands for each skill, by its id: a lesson of everyone's that teaches it. Pass them in order, so one page asks once. */
export async function listSkillPictures(
  skillIds: string[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links = await listSkillLessons(skillIds);
  return loadFirstPictures(links.map(({ lessonId, skillId }) => ({ id: skillId, lessonId })));
}
