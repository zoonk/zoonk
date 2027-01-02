import "server-only";
import { getLessonSkillRows, toIdKey } from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { getClassLearning } from "../day/get-class-learning";
import { listItemLessons, listItemSkills } from "../library/item-lessons";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { getGiveMenu } from "./get-to-give";
import { listStagesToAsk } from "./old-enough";
import { type Guess, type TaughtTopic, pickGuesses } from "./pick-guess";
import { readAgedRoom } from "./read-aged-room";

/** What we have on a topic: its lessons, and the skills of those before what else its official words ask. */
async function readTopic({
  itemId,
  language,
}: {
  itemId: string;
  language: string;
}): Promise<TaughtTopic> {
  const [lessons, skillIds] = await Promise.all([
    listItemLessons({ itemId, language }),
    listItemSkills(itemId),
  ]);

  const lessonIds = lessons.map(({ id }) => id);
  const rows = await getLessonSkillRows(toIdKey(lessonIds));

  const taught = lessonIds.flatMap((id) =>
    rows.filter(({ lessonId }) => lessonId === id).map(({ skillId }) => skillId),
  );

  return { lessonIds, skillIds: [...new Set([...taught, ...skillIds])] };
}

/**
 * What giving a class something opens on, ready to give with a press: one thing, or one for each group that's
 * stuck. Empty in a class nothing can be said about yet.
 */
export async function getGuesses({
  classSubjectId,
  personIds = [],
}: {
  classSubjectId: string;
  personIds?: readonly string[];
}): Promise<Guess[]> {
  "use cache: private";

  if (personIds.length > 0) {
    return [];
  }

  const [aged, menu, learning] = await Promise.all([
    readAgedRoom({ classSubjectId }),
    getGiveMenu({ classSubjectId }),
    getClassLearning({ classSubjectId }),
  ]);

  if (!aged) {
    return [];
  }

  const { age, room } = aged;

  const language = getTeachingLanguage(room.languages);

  const taught = await Promise.all(
    room.justTaughtIds.map((itemId) => readTopic({ itemId, language })),
  );

  const groups = learning?.groups ?? [];

  const askable = await listSkillsToPractice({
    skillIds: [
      ...taught.flatMap(({ skillIds }) => skillIds),
      ...groups.map(({ skillId }) => skillId),
    ],
    stages: listStagesToAsk(age),
  });

  return pickGuesses({
    askable,
    given: room.given,
    groups,
    nextLessonId: menu.status === "ready" ? (menu.data?.lessons[0]?.id ?? null) : null,
    taught,
  });
}
