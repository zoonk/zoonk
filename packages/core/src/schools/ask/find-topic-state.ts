import "server-only";
import { getLibraryPage } from "../library/get-library";
import { findTopics } from "./find-topics";
import { type QueryContext, type TopicsAnswer } from "./query-answer";

const MOST_TOPICS = 3;

/** The official topics a question names, and whether the lesson plan of each is there, on its way or neither. */
export async function findTopicState({
  query,
  schoolId,
}: QueryContext): Promise<TopicsAnswer | null> {
  const { classIds, topic } = query;

  if (!topic) {
    return null;
  }

  const found = await findTopics({ schoolId, typed: topic });

  if (found.status !== "ready") {
    return null;
  }

  const items = await Promise.all(
    found.data.items.slice(0, MOST_TOPICS).map(async ({ classes, code, credit, id, title }) => {
      const fit = classes.find(({ classId }) => classIds.includes(classId));
      const page = await getLibraryPage({ classSubjectId: fit?.subjectId, itemId: id, schoolId });

      return page.status === "ready"
        ? [
            {
              code,
              credit,
              id,
              subjectId: page.data.track?.classSubjectId ?? null,
              title,
              wait: page.data.wait,
            },
          ]
        : [];
    }),
  );

  return { is: "topics", items: items.flat(), query };
}
