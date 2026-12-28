import "server-only";
import { listItemLessons } from "../library/item-lessons";
import { type ListedItem } from "../library/library-contract";
import { listGradeItems } from "../library/shared-items";

/** Many topics have no question yet, so more are looked at than a class reaches soon. */
const MOST_LOOKED_AT = 24;
/** The lessons to put on a wall are the ones of what the class is at. */
const MOST_WITH_LESSONS = 4;

/** An official list of topics one grade of a class follows. */
export type FollowedTopics = { curriculum: string; gradeKey: string; subjectKey: string };

/**
 * The official topics a class is at, the one it had last and then the next ones. With nothing taught or planned
 * yet, it's at the first.
 */
export async function listTopicsNow({
  follows,
  lastItemIds,
}: {
  follows: readonly FollowedTopics[];
  /** What its last class was about, or is today. */
  lastItemIds: readonly string[];
}): Promise<ListedItem[]> {
  const lists = await Promise.all(follows.map((one) => listGradeItems(one)));

  return lists.flatMap((topics) => {
    const at = Math.max(
      topics.findLastIndex(({ id }) => lastItemIds.includes(id)),
      0,
    );

    return topics.slice(at, at + MOST_LOOKED_AT);
  });
}

/** The lessons somebody wrote about the topics a class is at. */
export async function listTopicLessons(topics: readonly ListedItem[]): Promise<string[]> {
  const lessons = await Promise.all(
    topics.slice(0, MOST_WITH_LESSONS).map(({ id }) => listItemLessons(id)),
  );

  return lessons.flat().map(({ id }) => id);
}
