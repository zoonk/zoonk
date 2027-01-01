import { type MissedClass } from "./day-contract";
import { type MyWork } from "./list-my-work";
import { type Library } from "./plan-day";

/** What was on the board of each class of a day, and at least what it was about when it left nothing to do. */
export function listMissedClasses({
  day,
  library,
  mine,
}: {
  day: string;
  library: Pick<Library, "lessonsOfItem" | "topics">;
  mine: MyWork;
}): MissedClass[] {
  return mine.subjects.flatMap((subject) => {
    const hasWork = mine.work.some(
      (one) =>
        one.classSubjectId === subject.id &&
        one.isGiven &&
        one.path === null &&
        one.givenOn === day,
    );

    return subject.taught
      .filter((session) => session.day === day)
      .flatMap(({ itemIds, photos, sessionId, topicIds }) => {
        const topics = topicIds.flatMap((id) => library.topics.get(id) ?? []);
        const picture = topics.find((topic) => topic.picture)?.picture ?? null;
        const title = topics.map((topic) => topic.title).join(", ") || null;
        const hasLesson = hasWork || itemIds.some((id) => library.lessonsOfItem.has(id));

        return photos.length > 0 || (title && !hasLesson)
          ? [{ photos, picture, sessionId, subject, title }]
          : [];
      });
  });
}
