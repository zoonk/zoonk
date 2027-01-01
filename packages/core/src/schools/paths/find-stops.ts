import "server-only";
import { type WrittenLesson } from "../../library/lessons/list-written-lessons";
import { isOldEnough, listStagesFor } from "../work/old-enough";
import { pickPractice } from "../work/pick-practice";
import { pickStage } from "../work/practice-to-give";
import { type PathReaders, type StopsLibrary, type TopicRow } from "./load-stops";
import { type FoundStop, type PathGoal } from "./path-contract";
import { FEWEST_QUESTIONS, type WantedStop } from "./plan-path";

/** The topics that ask a skill of these students: their own grade's, or the nearest grade's before it. */
function listTopics({
  library: { topics },
  readers: { curriculum, gradeKey },
  skillId,
}: {
  library: StopsLibrary;
  readers: PathReaders;
  skillId: string;
}): TopicRow[] {
  const all = (topics.get(curriculum ?? "") ?? []).filter(({ skillIds }) =>
    skillIds.includes(skillId),
  );

  const inGrade = all.filter(({ gradeKeys }) => gradeKeys.includes(gradeKey));
  // A curriculum lists its grades in order, so the last one is the nearest that came before.
  return inGrade.length > 0 ? inGrade : all.slice(-1);
}

export function showGoal({
  library: { names, pictures, topicPictures, topics },
  skillId,
}: {
  library: StopsLibrary;
  skillId: string;
}): PathGoal {
  const topic = [...topics.values()].flat().find(({ skillIds }) => skillIds.includes(skillId));

  return {
    id: skillId,
    name: names.get(skillId) ?? "",
    picture: pictures.get(skillId) ?? topicPictures.get(topic?.id ?? "") ?? null,
  };
}

/**
 * The lesson that teaches a skill to these students. One made for their age comes first, then one of their own topics,
 * then one their class never had.
 */
function pickLesson({
  library: { lessonsOfTopic, links, ownLessonIds, written },
  readers: { age, givenLessonIds, ownLessonIds: theirs },
  skillId,
  topics,
}: {
  library: StopsLibrary;
  readers: PathReaders;
  skillId: string;
  topics: readonly TopicRow[];
}): WrittenLesson | null {
  const ofTopics = topics.flatMap(({ id }) => lessonsOfTopic.get(id) ?? []);

  const teaches = links.flatMap(({ lessonId, skillId: taught }) => {
    const isTheirs = !ownLessonIds.has(lessonId) || theirs.includes(lessonId);
    return taught === skillId && isTheirs ? (written.get(lessonId) ?? []) : [];
  });

  const fits = (lessons: readonly WrittenLesson[]) =>
    lessons.filter(({ stage }) => isOldEnough({ age, stage }));

  const found = fits(teaches);
  const stages = listStagesFor(age);

  const rank = ({ id, stage }: WrittenLesson) => [
    stages.indexOf(stage),
    ofTopics.some((lesson) => lesson.id === id) ? 0 : 1,
    givenLessonIds.includes(id) ? 1 : 0,
  ];

  const byRank = (a: WrittenLesson, b: WrittenLesson) => {
    const other = rank(b);
    return rank(a).reduce((sum, part, place) => sum || part - (other[place] ?? 0), 0);
  };

  return (found.length > 0 ? found : fits(ofTopics)).toSorted(byRank)[0] ?? null;
}

/** Null where nothing teaches the skill and there's no official topic to have a lesson written from. */
export function findLessonStop({
  library,
  readers,
  skillId,
}: {
  library: StopsLibrary;
  readers: PathReaders;
  skillId: string;
}): FoundStop | null {
  const topics = listTopics({ library, readers, skillId });
  const lesson = pickLesson({ library, readers, skillId, topics });
  const shown = showGoal({ library, skillId });

  if (lesson) {
    return {
      itemId: null,
      itemIds: [],
      key: `lesson:${lesson.id}`,
      kind: "lesson",
      lessonId: lesson.id,
      minutes: lesson.minutes,
      picture: lesson.picture ?? shown.picture,
      skillId,
      state: "ready",
      title: lesson.title,
    };
  }

  const [topic] = topics;
  const state = topic && library.stateOf(topic.id, readers);

  // One that failed for good waits for our team, and asking again would only say so again.
  if (!topic || state === "stopped") {
    return null;
  }

  return {
    itemId: topic.id,
    itemIds: [],
    key: `topic:${topic.id}`,
    kind: "lesson",
    lessonId: null,
    minutes: null,
    picture: shown.picture,
    skillId,
    state: state === "writing" || readers.askedItemIds.includes(topic.id) ? "making" : "missing",
    title: shown.name,
  };
}

/** Practice on one skill alone. What a lesson of the same path asks isn't asked again. */
export function findPracticeStop({
  answered,
  besideLessonIds,
  library,
  readers: { age },
  skillId,
}: {
  /** What these students answered before, which comes last. */
  answered: ReadonlySet<string>;
  besideLessonIds: readonly string[];
  library: StopsLibrary;
  readers: PathReaders;
  skillId: string;
}): FoundStop {
  const inLessons = new Set(
    besideLessonIds.flatMap((id) => library.asked.get(id)?.map(({ itemId }) => itemId) ?? []),
  );

  const candidates = (library.questions.get(skillId) ?? []).filter(({ id }) => !inLessons.has(id));

  const itemIds = pickPractice({
    answeredItemIds: answered,
    candidates: pickStage({ age, candidates, skillId }),
    skillId,
  });

  const isReady = itemIds.length >= FEWEST_QUESTIONS;
  const waits = library.making.has(skillId) ? "making" : "missing";
  const { name, picture } = showGoal({ library, skillId });

  return {
    itemId: null,
    itemIds: isReady ? itemIds : [],
    key: `practice:${skillId}`,
    kind: "practice",
    lessonId: null,
    minutes: null,
    picture,
    skillId,
    state: isReady ? "ready" : waits,
    title: name,
  };
}

/** What each activity would be made of, leaving out a lesson nobody can have. */
export function findStops({
  answered,
  library,
  readers,
  wanted,
}: {
  answered: ReadonlySet<string>;
  library: StopsLibrary;
  readers: PathReaders;
  wanted: readonly WantedStop[];
}): FoundStop[] {
  const lessons = new Map(
    wanted
      .filter(({ kind }) => kind === "lesson")
      .map(({ skillId }) => [skillId, findLessonStop({ library, readers, skillId })]),
  );

  const besideLessonIds = [...lessons.values()].flatMap((stop) => stop?.lessonId ?? []);

  return wanted.flatMap(({ kind, skillId }) =>
    kind === "lesson"
      ? (lessons.get(skillId) ?? [])
      : [findPracticeStop({ answered, besideLessonIds, library, readers, skillId })],
  );
}
