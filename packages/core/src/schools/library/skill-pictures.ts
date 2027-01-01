import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { readSharedLibrary } from "../access/shared-library";
import { CURRICULA_TAG } from "../curricula/shared-curricula";
import { loadTopicPictures } from "./topic-pictures";

/**
 * What stands for each skill at a school, by its id: a lesson's that teaches it, or its official topic's own until it
 * has one. Pass them in order, so one page asks once.
 */
export async function pictureSkills(skillIds: string[]): Promise<ReadonlyMap<string, LessonIcon>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CURRICULA_TAG, SCHOOL_LIBRARY_CACHE_TAG);

  const taught = await listSkillPictures(skillIds);
  const untaught = skillIds.filter((id) => !taught.has(id));

  if (untaught.length === 0) {
    return taught;
  }

  const links = await readSharedLibrary((db) =>
    db.query.curriculumItemSkills.findMany({
      columns: { itemId: true, skillId: true },
      orderBy: { itemId: "asc" },
      where: { skillId: { in: untaught } },
    }),
  );

  const topics = await loadTopicPictures(links.map(({ itemId }) => itemId));

  const own = links.flatMap(({ itemId, skillId }): [string, LessonIcon][] => {
    const picture = topics.get(itemId);
    return picture ? [[skillId, picture]] : [];
  });

  // The first topic of each stands for it, as the first lesson does.
  return new Map([...own.toReversed(), ...taught]);
}
