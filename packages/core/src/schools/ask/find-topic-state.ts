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

  const { items: named } = found.data;

  const read = (id: string) => {
    const fit = named
      .find((item) => item.id === id)
      ?.classes.find(({ classId }) => classIds.includes(classId));

    return getLibraryPage({ classSubjectId: fit?.subjectId, itemId: id, schoolId });
  };

  const first = await Promise.all(named.slice(0, MOST_TOPICS).map(({ id }) => read(id)));

  // Nobody teaches an exam's own code: what's ready or not are the topics it asks about.
  const ids = first.flatMap((page) => {
    if (page.status !== "ready") {
      return [];
    }

    const { asksAbout, item } = page.data;
    return item.isExam ? asksAbout.map(({ id }) => id) : [item.id];
  });

  const pages = await Promise.all([...new Set(ids)].slice(0, MOST_TOPICS).map((id) => read(id)));

  const items = pages.flatMap((page) => {
    if (page.status !== "ready") {
      return [];
    }

    const { item, track, wait } = page.data;
    const { code, credit, id, title } = item;
    return [{ code, credit, id, subjectId: track?.classSubjectId ?? null, title, wait }];
  });

  return { is: "topics", items, query };
}
