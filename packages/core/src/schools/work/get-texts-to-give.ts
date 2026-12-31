import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { listItemTasks } from "../library/shared-tasks";
import { type TextToRead, listTextsFor } from "../reading/reading-texts";
import { listTopicsNow } from "../room/topics-now";
import { seeRubrics } from "../writing/see-rubrics";
import { getOldest, isOldEnough } from "./old-enough";
import { seeToGive } from "./see-to-give";

const MOST_IDEAS = 3;

export type WritingIdea = { id: string; picture: LessonIcon | null; title: string };

/** What we wrote for a class to write about the topics it's at, from the one it had last. */
export async function getWritingIdeas({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<WritingIdea[]> {
  "use cache: private";
  const answer = await askSchool(seeToGive, { classSubjectId });
  const room = answer.status === "ready" ? answer.data : null;
  const age = room?.hasLessons ? getOldest(room) : null;

  if (!room || age === null) {
    return [];
  }

  const topics = await listTopicsNow(room);
  const tasks = await Promise.all(topics.map(({ id }) => listItemTasks(id)));

  return tasks
    .flatMap((own, index) =>
      own
        .filter(({ stage }) => isOldEnough({ age, stage }))
        .slice(0, 1)
        .map(({ content, id }) => ({
          id,
          picture: topics[index]?.picture ?? null,
          title: content.title,
        })),
    )
    .slice(0, MOST_IDEAS);
}

/** What this class could read aloud, the easiest first. Null where the school doesn't listen. */
export async function getTextsToGive({
  classSubjectId,
}: {
  classSubjectId: string;
}): Promise<SchoolAnswer<TextToRead[] | null>> {
  "use cache: private";

  return withData(await askSchool(seeToGive, { classSubjectId }), async (room) => ({
    data: room.canListen
      ? await listTextsFor({ age: getOldest(room), languages: [...room.languages].toSorted() })
      : null,
    status: "ready",
  }));
}

/** What a text could be read for in this class. */
export async function getRubrics({ classSubjectId }: { classSubjectId: string }) {
  "use cache: private";

  return askSchool(seeRubrics, { classSubjectId });
}
