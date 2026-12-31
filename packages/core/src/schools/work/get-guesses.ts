import "server-only";
import { getLessonSkillRows, toIdKey } from "../../library/_utils/shared-rows";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { askSchool } from "../access/run-school-capability";
import { getClassLearning } from "../day/get-class-learning";
import { listItemLessons, listItemSkills } from "../library/item-lessons";
import { getGiveMenu } from "./get-to-give";
import { STAGES, getOldest, isOldEnough } from "./old-enough";
import { type Guess, type TaughtTopic, pickGuesses } from "./pick-guess";
import { seeToGive } from "./see-to-give";

/** What we have on a topic: its lessons, and the skills of those before what else its official words ask. */
async function readTopic(itemId: string): Promise<TaughtTopic> {
  const [lessons, skillIds] = await Promise.all([listItemLessons(itemId), listItemSkills(itemId)]);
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
export async function getGuesses({ classSubjectId }: { classSubjectId: string }): Promise<Guess[]> {
  "use cache: private";

  const [answer, menu, learning] = await Promise.all([
    askSchool(seeToGive, { classSubjectId }),
    getGiveMenu({ classSubjectId }),
    getClassLearning({ classSubjectId }),
  ]);

  const room = answer.status === "ready" ? answer.data : null;
  const age = room?.hasLessons ? getOldest(room) : null;

  if (!room || age === null) {
    return [];
  }

  const taught = await Promise.all(room.justTaughtIds.map((id) => readTopic(id)));
  const groups = learning?.group ? [learning.group] : [];

  const askable = await listSkillsToPractice({
    skillIds: [
      ...taught.flatMap(({ skillIds }) => skillIds),
      ...groups.map(({ skillId }) => skillId),
    ],
    stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
  });

  return pickGuesses({
    askable,
    given: room.given,
    groups,
    nextLessonId: menu.status === "ready" ? (menu.data?.lessons[0]?.id ?? null) : null,
    taught,
  });
}
