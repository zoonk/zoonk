import { asc, type tables } from "@zoonk/db";
import { type BrandTopic } from "../directory/contract";

/** A brand's topics in its page's order, with their name in one language. */
export const topicsIn = (language: string) =>
  ({
    columns: { id: true },
    orderBy: (row: typeof tables.brandTopics) => [asc(row.position), asc(row.id)],
    with: { words: { columns: { name: true }, where: { language } } },
  }) as const;

/** The topics people can pick, which have a name in this language and a course, and who's on them. */
export function groupByTopic<Course extends { topicId: string | null }>({
  courses,
  topics,
}: {
  courses: readonly Course[];
  topics: readonly { id: string; words: readonly { name: string }[] }[];
}): { courses: Course[]; topics: BrandTopic[] } {
  const named = topics.flatMap(({ id, words: [words] }) =>
    words ? [{ id, name: words.name }] : [],
  );

  const ids = new Set(named.map(({ id }) => id));

  const placed = courses.map((course) =>
    course.topicId && !ids.has(course.topicId) ? { ...course, topicId: null } : course,
  );

  return {
    courses: placed,
    topics: named.filter(({ id }) => placed.some(({ topicId }) => topicId === id)),
  };
}
