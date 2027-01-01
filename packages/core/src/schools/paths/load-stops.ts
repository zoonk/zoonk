import "server-only";
import {
  getLessonSkillRows,
  getSkillNameRows,
  getSkillsBefore,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { readSkillQuestions } from "../../library/items/practice-bank";
import { listLessonQuestions } from "../../library/lessons/list-lesson-questions";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { listSkillLessons } from "../../library/skills/list-skill-lessons";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { type ItemState, readContentState } from "../content/content-state";
import { listItemsOfSkills } from "../library/exam-lists";
import { listItemLessons } from "../library/item-lessons";
import { listItemNames } from "../library/shared-items";
import { pickStage } from "../work/old-enough";
import { listSkillsBeingMade } from "./make-practice";

/** What a skill is built on that a path may begin with. */
const MOST_BEFORE = 3;

/** Whose path it is, as far as what it's made of goes: one grade of one of a class's subjects. */
export type PathReaders = {
  age: number;
  askedItemIds: readonly string[];
  curriculum: string | null;
  gradeKey: string;
  givenLessonIds: readonly string[];
  language: string;
  ownLessonIds: readonly string[];
};

export type TopicRow = Awaited<ReturnType<typeof listItemsOfSkills>>[number];

/** The topics behind these skills in every curriculum these students follow, by curriculum. */
async function loadTopics({
  curricula,
  skillIds,
}: {
  curricula: readonly string[];
  skillIds: string[];
}): Promise<Map<string, TopicRow[]>> {
  const found = await Promise.all(
    curricula.map(
      async (framework) => [framework, await listItemsOfSkills({ framework, skillIds })] as const,
    ),
  );

  return new Map(found);
}

/** How far the lessons of each topic are, for each language and age asked for. */
async function loadStates({
  itemIds,
  readers,
}: {
  itemIds: string[];
  readers: readonly PathReaders[];
}): Promise<(itemId: string, asked: PathReaders) => ItemState["lessons"]> {
  const keyOf = ({ age, language }: PathReaders) => `${language}:${pickStage(age) ?? ""}`;
  const kinds = new Map(readers.map((one) => [keyOf(one), one]));

  const states = new Map(
    await Promise.all(
      [...kinds].map(async ([key, { age, language }]) => {
        const stage = pickStage(age);

        return [
          key,
          stage === undefined
            ? new Map<string, ItemState>()
            : await readContentState({ itemIds, language, stage }),
        ] as const;
      }),
    ),
  );

  return (itemId, asked) => states.get(keyOf(asked))?.get(itemId)?.lessons ?? "none";
}

/** What each skill is built on, in the order somebody said it. */
async function loadBefore(skillIds: readonly string[]): Promise<Map<string, string[]>> {
  const rows = await Promise.all(
    skillIds.map(async (id) => {
      const before = await getSkillsBefore([id]);

      return [
        id,
        before.map(({ prerequisiteId }) => prerequisiteId).slice(0, MOST_BEFORE),
      ] as const;
    }),
  );

  return new Map(rows);
}

/** Everything the library has on what some students would work on, read once for all of them. */
export async function loadStops({
  goalIds,
  otherIds,
  readers,
}: {
  goalIds: readonly string[];
  /** Skills that only need a name and a picture, as what else could be a goal. */
  otherIds: readonly string[];
  readers: readonly PathReaders[];
}) {
  const before = await loadBefore(toIdKey(goalIds));
  const skillIds = toIdKey([...goalIds, ...[...before.values()].flat()]);
  const namedIds = toIdKey([...skillIds, ...otherIds]);
  const curricula = toIdKey(readers.map(({ curriculum }) => curriculum));
  const ownLessonIds = toIdKey(readers.flatMap((one) => one.ownLessonIds));

  const [questions, links, ownLinks, topics, names, pictures, making] = await Promise.all([
    readSkillQuestions(skillIds),
    listSkillLessons(skillIds),
    getLessonSkillRows(ownLessonIds),
    loadTopics({ curricula, skillIds }),
    getSkillNameRows(namedIds),
    listSkillPictures(namedIds),
    listSkillsBeingMade(skillIds),
  ]);

  // A language's lessons open in their own course's order, so none is given out of it.
  const taught = [...links.filter(({ isOfLanguage }) => !isOfLanguage), ...ownLinks];
  const itemIds = toIdKey([...topics.values()].flat().map(({ id }) => id));

  const [topicLessons, topicNames, stateOf] = await Promise.all([
    Promise.all(itemIds.map(async (id) => [id, await listItemLessons(id)] as const)),
    listItemNames(itemIds),
    loadStates({ itemIds, readers }),
  ]);

  const lessonsOfTopic = new Map(topicLessons);

  const lessons = await listWrittenLessons(toIdKey(taught.map(({ lessonId }) => lessonId)));

  const written = new Map(
    [...[...lessonsOfTopic.values()].flat(), ...lessons].map((lesson) => [lesson.id, lesson]),
  );

  const asked = await listLessonQuestions(toIdKey(written.keys()));

  return {
    asked: Map.groupBy(asked, ({ lessonId }) => lessonId),
    before,
    lessonsOfTopic,
    links: taught,
    making,
    names: new Map(names.map(({ id, name }) => [id, name])),
    ownLessonIds: new Set(ownLessonIds),
    pictures,
    questions: new Map(questions.map(({ candidates, id }) => [id, candidates])),
    stateOf,
    topicPictures: new Map(topicNames.map(({ id, picture }) => [id, picture])),
    topics,
    written,
  };
}

export type StopsLibrary = Awaited<ReturnType<typeof loadStops>>;
