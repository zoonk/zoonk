import "server-only";
import { type FollowedCourse, type OfficialCourse } from "../courses/followed-course";
import { listItemLessons } from "../library/item-lessons";
import { type ListedItem } from "../library/library-contract";
import { listGradeItems } from "../library/shared-items";

/** Many topics have no question yet, so more are looked at than a class reaches soon. */
const MOST_LOOKED_AT = 24;
/** The lessons to put on a wall are the ones of what the class is at. */
const MOST_WITH_LESSONS = 4;

function listOfficialTopics({ curriculum, gradeKey, subjectKey }: OfficialCourse) {
  return listGradeItems({ curriculum, gradeKey, subjectKey });
}

/**
 * The official topics of a class, from the one it had last to the next ones, and then back through the ones before.
 * With nothing taught or planned yet, it's at the first.
 */
export async function listTopicsNow({
  courses,
  lastItemIds,
}: {
  courses: readonly Pick<FollowedCourse, "official">[];
  /** What its last class was about, or is today. */
  lastItemIds: readonly string[];
}): Promise<ListedItem[]> {
  const lists = await Promise.all(
    courses.flatMap(({ official }) => (official ? [listOfficialTopics(official)] : [])),
  );

  return lists.flatMap((topics) => {
    const at = Math.max(
      topics.findLastIndex(({ id }) => lastItemIds.includes(id)),
      0,
    );

    return [...topics.slice(at), ...topics.slice(0, at).toReversed()].slice(0, MOST_LOOKED_AT);
  });
}

/** The lessons somebody wrote about the topics a class is at, in the language it's taught in. */
export async function listTopicLessons({
  language,
  topics,
}: {
  language: string;
  topics: readonly ListedItem[];
}): Promise<string[]> {
  const lessons = await Promise.all(
    topics
      .slice(0, MOST_WITH_LESSONS)
      .map(({ id: itemId }) => listItemLessons({ itemId, language })),
  );

  return lessons.flat().map(({ id }) => id);
}
