import "server-only";
import { isQuoted } from "@zoonk/ai/tasks/schools/file-topic-checks";
import { type FileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { matchFileLessons } from "@zoonk/ai/tasks/schools/match-file-lessons";
import { type ContentStage } from "@zoonk/db/enums";
import {
  type TopicLesson,
  findTopicLessonIds,
  listTopicLessons,
} from "../../library/lessons/find-topic-lessons";
import { workInSchool } from "../access/work-in-school";
import { askAboutContent } from "../ai/ask-about-content";
import { readContentState } from "../content/content-state";
import { hideNames } from "../messages/hide-names";
import { listNameWords } from "../messages/names-of-school";
import { listItemLessons } from "./item-lessons";
import { getSharedItem } from "./shared-items";

export type FoundTopic = FileTopics["topics"][number] & { itemId: string | null };

/**
 * `ready`: lessons we have teach it. `item` and `topic`: nobody wrote it yet, and everyone gets it: an official
 * item's lessons, or one on the topic by its name. `own`: only this file can teach it, so only its school has it.
 */
export type SortedTopic = {
  canDo: string;
  itemId: string | null;
  kind: "item" | "own" | "ready" | "topic";
  lessons: { id: string; title: string }[];
  /** What a textbook calls it, which is all a shared lesson is told. */
  name: string;
  title: string;
};

type Room = {
  grade: string;
  language: string;
  schoolId: string;
  stage: ContentStage | null;
  subject: string;
};

const MOST_LESSONS = 3;
/** Longer than any textbook's name for a topic, so it can't be a sentence of the file. */
const MOST_NAME_WORDS = 6;
const LEAST_QUOTED_WORDS = 3;

const countWords = (text: string) => text.trim().split(/\s+/u).length;

/** What no other source would have has to be there, word for word, or it was the model's easy way out. */
function isOnlyHere({ file, onlyHere }: { file: string; onlyHere: string | null }): boolean {
  return (
    onlyHere !== null &&
    countWords(onlyHere) >= LEAST_QUOTED_WORDS &&
    isQuoted({ file, quote: onlyHere })
  );
}

/** A name everybody would read may hold nobody of the school. */
function mayBeShared({ name, people }: { name: string; people: readonly string[] }): boolean {
  return (
    name.trim() !== "" &&
    countWords(name) <= MOST_NAME_WORDS &&
    hideNames(name, people).names.length === 0
  );
}

async function readSchool(schoolId: string): Promise<{ country: string; people: string[] }> {
  const read = await workInSchool(schoolId, async ({ db, school }) => ({
    country: school.place.split("-", 1)[0] ?? school.place,
    people: [...(await listNameWords(db)), school.name],
  }));

  return read ?? { country: "", people: [] };
}

/** An official item's own lessons first, then any other that shares words with the topic. */
async function findCandidates({
  country,
  room: { language, stage },
  topic: { itemId, name, title },
}: {
  country: string;
  room: Room;
  topic: FoundTopic;
}): Promise<TopicLesson[]> {
  const [ofItem, alike] = await Promise.all([
    itemId ? listItemLessons({ itemId, language }) : [],
    findTopicLessonIds({ country, language, names: [name, title], stage }),
  ]);

  const own = ofItem.filter((lesson) => lesson.stage === stage).map(({ id }) => id);
  return listTopicLessons([...new Set([...own, ...alike])]);
}

/**
 * Which of our lessons really teach each topic, judged and not guessed from a shared word, and whether its name is
 * anybody's. Whoever judges never sees the file, and a topic it doesn't answer for stays at the school.
 */
async function judgeLessons({
  candidates,
  room: { grade, schoolId, subject },
  topics,
}: {
  candidates: readonly TopicLesson[][];
  room: Room;
  topics: readonly FoundTopic[];
}): Promise<{ isGeneral: boolean; lessons: TopicLesson[] }[]> {
  const lessons = [...new Map(candidates.flat().map((lesson) => [lesson.id, lesson])).values()];

  if (topics.length === 0) {
    return [];
  }

  const answer = await askAboutContent({
    ask: () =>
      matchFileLessons({
        analytics: { contentScope: "personal", schoolId },
        grade,
        lessons: lessons.map(({ teaches, title }) => `${title}. ${teaches}`),
        subject,
        topics: topics.map(({ canDo, name, title }) => ({ name, teaches: `${title}. ${canDo}` })),
      }),
    schoolId,
  });

  return topics.map((_, index) => {
    const said = answer?.data.topics.find(({ topic }) => topic === index + 1);
    const near = new Set(candidates[index]?.map(({ id }) => id));

    return {
      isGeneral: said?.isGeneral ?? false,
      lessons: [...new Set(said?.lessons)]
        .flatMap((number) => lessons[number - 1] ?? [])
        .filter(({ id }) => near.has(id))
        .slice(0, MOST_LESSONS),
    };
  });
}

/** Whether everyone's lessons of its item are still to be written. */
async function awaitsItem({
  itemId,
  room: { language, stage },
}: {
  itemId: string | null;
  room: Room;
}): Promise<boolean> {
  const item = itemId ? await getSharedItem(itemId) : null;

  if (!item) {
    return false;
  }

  const states = await readContentState({ itemIds: [item.id], language, stage });
  const lessons = states.get(item.id)?.lessons ?? "none";
  return lessons === "none" || lessons === "writing";
}

/**
 * What each topic of a teacher's file becomes. What we have comes first, then what everyone would get, and only
 * what nothing but this file can teach is written for one school.
 */
export async function sortFileTopics({
  file,
  room,
  topics,
}: {
  file: string;
  room: Room;
  topics: readonly FoundTopic[];
}): Promise<SortedTopic[]> {
  const { country, people } = await readSchool(room.schoolId);

  const isOwn = topics.map(
    ({ name, onlyHere }) => isOnlyHere({ file, onlyHere }) || !mayBeShared({ name, people }),
  );

  const candidates = await Promise.all(
    topics.map(async (topic, index) =>
      isOwn[index] ? [] : findCandidates({ country, room, topic }),
    ),
  );

  const judged = await judgeLessons({ candidates, room, topics });

  return Promise.all(
    topics.map(async ({ canDo, itemId, name, title }, index): Promise<SortedTopic> => {
      const { isGeneral = false, lessons = [] } = judged[index] ?? {};

      const found = isOwn[index]
        ? []
        : lessons.map(({ id, title: called }) => ({ id, title: called }));

      const topic = { canDo, itemId, lessons: found, name, title };

      if (found.length > 0) {
        return { ...topic, kind: "ready" };
      }

      if (isOwn[index]) {
        return { ...topic, kind: "own" };
      }

      // An item's lessons are told nothing of the file, not even its name for the topic.
      if (await awaitsItem({ itemId, room })) {
        return { ...topic, kind: "item" };
      }

      return { ...topic, kind: isGeneral ? "topic" : "own" };
    }),
  );
}
