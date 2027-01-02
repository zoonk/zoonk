import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { loadNamedIcons } from "../../library/icons/load-named-icons";
import { loadFirstPictures } from "../../library/lessons/first-pictures";
import { readSharedLibrary } from "../access/shared-library";

/** What stands for each official topic, by its id: its first lesson's picture, or its own until it has a lesson. */
export async function loadTopicPictures(
  itemIds: readonly string[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  if (itemIds.length === 0) {
    return new Map();
  }

  const ids = [...new Set(itemIds)];

  const { items, links } = await readSharedLibrary(async (db) => ({
    items: await db.query.curriculumItems.findMany({
      columns: { id: true, picture: true },
      where: { id: { in: ids }, picture: { isNotNull: true } },
    }),
    links: await db.query.curriculumItemLessons.findMany({
      columns: { itemId: true, lessonId: true },
      where: { checkedAt: { isNotNull: true }, itemId: { in: ids } },
    }),
  }));

  const taught = await loadFirstPictures(
    links.map(({ itemId, lessonId }) => ({ id: itemId, lessonId })),
  );

  const untaught = items.filter(({ id }) => !taught.has(id));
  const icons = await loadNamedIcons(untaught.map(({ picture }) => picture));

  return new Map([
    ...untaught.flatMap(({ id, picture }): [string, LessonIcon][] => {
      const icon = picture && icons.get(picture);
      return icon ? [[id, icon]] : [];
    }),
    ...taught,
  ]);
}

/** The same topics, each with its picture. */
export async function pictureTopics<Topic extends { id: string }>(
  topics: readonly Topic[],
): Promise<(Topic & { picture: LessonIcon | null })[]> {
  const pictures = await loadTopicPictures(topics.map(({ id }) => id));
  return topics.map((topic) => ({ ...topic, picture: pictures.get(topic.id) ?? null }));
}

/** The same for a school's own topics, which nobody writes lessons from: `picture` comes as the library's name for it. */
export async function pictureOwnTopics<Topic extends { picture: string | null }>(
  topics: readonly Topic[],
): Promise<(Omit<Topic, "picture"> & { picture: LessonIcon | null })[]> {
  const icons = await loadNamedIcons(topics.map(({ picture }) => picture));

  return topics.map((topic) => ({
    ...topic,
    picture: (topic.picture && icons.get(topic.picture)) || null,
  }));
}
