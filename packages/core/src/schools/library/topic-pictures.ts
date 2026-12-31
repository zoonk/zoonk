import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { loadFirstPictures } from "../../library/lessons/first-pictures";
import { readSharedLibrary } from "../access/shared-library";

/** What stands for each official topic, by its id. */
async function loadTopicPictures(
  itemIds: readonly string[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  if (itemIds.length === 0) {
    return new Map();
  }

  const links = await readSharedLibrary((db) =>
    db.query.curriculumItemLessons.findMany({
      columns: { itemId: true, lessonId: true },
      where: { checkedAt: { isNotNull: true }, itemId: { in: [...new Set(itemIds)] } },
    }),
  );

  return loadFirstPictures(links.map(({ itemId, lessonId }) => ({ id: itemId, lessonId })));
}

/** The same topics, each with its picture. */
export async function pictureTopics<Topic extends { id: string }>(
  topics: readonly Topic[],
): Promise<(Topic & { picture: LessonIcon | null })[]> {
  const pictures = await loadTopicPictures(topics.map(({ id }) => id));
  return topics.map((topic) => ({ ...topic, picture: pictures.get(topic.id) ?? null }));
}
