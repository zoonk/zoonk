import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type LessonCover, loadLessonCovers } from "../../library/lessons/lesson-covers";
import { chapterKey } from "../path/chapter-turns";
import { type LessonSubject, subjectsBySkill } from "../path/lesson-subject";
import { type PathItem, isCloser } from "../path/path-item";
import { CLOSER_STATES, findNextItem, isPathLesson } from "../path/path-stages";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import {
  type NumberedStage,
  type Stage,
  listNumberedStages,
  listOneStageChapters,
} from "../path/stages";
import {
  type GoalStageRow,
  type GoalStageView,
  type Road,
  type StageCloser,
} from "../stage-contract";
import { loadChapterTitles } from "./plan-view";

/** A wide screen's road holds about this many, and a story's column a third of it. */
const ROAD_STAGES = 20;
export const STORY_ROAD_STAGES = 9;
/** Where the learner is on the road. */
const ROAD_CENTER = 0.4;

/** A closer over lessons a test found known has nothing to ask, so the road leaves it out. */
function toStageCloser({
  closer,
  next,
}: {
  closer: PathItem | null;
  next: PathItem | undefined;
}): StageCloser | null {
  if (!closer || !isCloser(closer) || closer.kind === "practice" || closer.status === "testedOut") {
    return null;
  }

  return {
    kind: closer.kind === "boss" ? "trickster" : "call",
    planItemId: closer.id,
    state: closer === next ? "current" : CLOSER_STATES[closer.status],
    stopKey: closer.key,
  };
}

export type StageCards = {
  askedOften: ReadonlySet<string>;
  covers: ReadonlyMap<string, LessonCover>;
  oneStage: ReadonlySet<string>;
  subjects: ReadonlyMap<string, LessonSubject>;
  titles: ReadonlyMap<string, string>;
  topics: ReadonlyMap<string, string>;
};

/** What names and pictures `shown`, with `stages` the whole path's. */
export async function loadStageCards({
  client,
  graph,
  settings,
  shown,
  stages,
}: {
  client?: TransactionClient;
  graph: PlanGraph;
  /** Only where a stage says how often the exam asks it. */
  settings?: Pick<PlanSettings, "askedOften">;
  shown: readonly Stage<PathItem>[];
  stages: readonly Stage<PathItem>[];
}): Promise<StageCards> {
  const first = shown.flatMap(({ lessons }) => lessons[0] ?? []);

  const [covers, titles] = await Promise.all([
    loadLessonCovers({ client, lessonIds: first.flatMap((item) => item.lessonId ?? []) }),
    loadChapterTitles([...new Set(first.flatMap((item) => item.chapterId ?? []))], client),
  ]);

  return {
    askedOften: new Set(settings?.askedOften),
    covers,
    oneStage: listOneStageChapters(stages),
    subjects: subjectsBySkill(graph),
    titles,
    topics: new Map(graph.skills.map((skill) => [skill.skillId, skill.name])),
  };
}

export function getStageTitle({
  cards,
  lessons: [first],
}: Pick<Stage<PathItem>, "lessons"> & { cards: StageCards }): string {
  if (!first) {
    return "";
  }

  const chapter =
    cards.titles.get(first.chapterId ?? "") ?? cards.topics.get(first.skillId ?? "") ?? first.title;

  return cards.oneStage.has(chapterKey(first))
    ? chapter
    : (cards.covers.get(first.lessonId ?? "")?.setTitle ?? chapter);
}

/** The name of each of `shown`, in order, with `stages` the whole path's. */
export async function loadStageTitles({
  client,
  graph,
  shown,
  stages,
}: Parameters<typeof loadStageCards>[0]): Promise<string[]> {
  const cards = await loadStageCards({ client, graph, shown, stages });
  return shown.map(({ lessons }) => getStageTitle({ cards, lessons }));
}

function getItemSubject({
  item,
  subjects,
}: {
  item: PathItem | undefined;
  subjects: StageCards["subjects"];
}): string | null {
  return (item?.facts?.subject ?? subjects.get(item?.skillId ?? ""))?.area || null;
}

/** Over without a lesson studied, so a drawing can tell it from one the learner learned. */
function isKnown({
  lessonsKnown,
  lessonsTotal,
  state,
}: Pick<Stage<PathItem>, "lessonsKnown" | "lessonsTotal" | "state">): boolean {
  return state === "done" && lessonsTotal > 0 && lessonsKnown === lessonsTotal;
}

export function toStageView({
  cards,
  isExam,
  next,
  stage,
}: {
  cards: StageCards;
  isExam: boolean;
  next: PathItem | undefined;
  stage: Stage<PathItem>;
}): GoalStageView {
  const [first] = stage.lessons;

  return {
    ...(cards.askedOften.has(first?.skillId ?? "") && { askedOften: true }),
    closer: toStageCloser({ closer: stage.closer, next }),
    id: stage.id,
    ...(isKnown(stage) && { known: true }),
    lessonsDone: stage.lessonsDone,
    lessonsTotal: stage.lessonsTotal,
    number: stage.number,
    picture: cards.covers.get(first?.lessonId ?? "")?.picture ?? null,
    state: stage.state,
    subject: isExam ? getItemSubject({ item: first, subjects: cards.subjects }) : null,
    title: getStageTitle({ cards, lessons: stage.lessons }),
  };
}

/** The stage the learner is in, or the one whose closer comes next. */
export function findCurrentStage({
  next,
  stages,
}: {
  next: PathItem | undefined;
  stages: readonly NumberedStage<PathItem>[];
}): NumberedStage<PathItem> | undefined {
  return stages.find(
    ({ closer, state }) => state === "current" || (closer !== null && closer === next),
  );
}

/** Up to `count` stages around `center`, and as many at either end of the path. */
export function listRoadStages({
  center,
  count = ROAD_STAGES,
  stages,
}: {
  center: NumberedStage<PathItem> | undefined;
  count?: number;
  stages: readonly NumberedStage<PathItem>[];
}): NumberedStage<PathItem>[] {
  const place = center ? stages.indexOf(center) : stages.length - 1;
  const last = Math.max(0, stages.length - count);
  const start = Math.min(Math.max(0, place - Math.floor(count * ROAD_CENTER)), last);

  return stages.slice(start, start + count);
}

/** Null for a goal without stages, such as a quick explanation. */
export function toRoad({
  cards,
  items,
  shown,
  stages,
}: {
  cards: StageCards;
  items: readonly PathItem[];
  shown: readonly NumberedStage<PathItem>[];
  stages: readonly NumberedStage<PathItem>[];
}): Road | null {
  const next = findNextItem(items);
  const current = findCurrentStage({ next, stages });

  return shown.length === 0
    ? null
    : {
        current: current ? { id: current.id, number: current.number } : null,
        stages: shown.map((stage) => ({
          closer: toStageCloser({ closer: stage.closer, next }),
          id: stage.id,
          ...(isKnown(stage) && { known: true }),
          number: stage.number,
          state: stage.state,
          title: getStageTitle({ cards, lessons: stage.lessons }),
        })),
        total: stages.length,
      };
}

type ListedStage = { isSettled: boolean; row: GoalStageRow };

/** Over, or not begun: a stage with a lesson done or under way keeps a row of its own. */
function isSettled({
  stage: { lessons, state },
  startedItemIds,
}: {
  stage: Stage<PathItem>;
  startedItemIds: ReadonlySet<string>;
}): boolean {
  return (
    !lessons.some((item) => startedItemIds.has(item.id ?? "")) &&
    (state === "done" || (state === "todo" && lessons.every((item) => item.status === "todo")))
  );
}

function isSameRun(last: ListedStage, stage: ListedStage): boolean {
  return (
    last.isSettled &&
    stage.isSettled &&
    last.row.state === stage.row.state &&
    last.row.closer === null &&
    last.row.askedOften === stage.row.askedOften &&
    last.row.known === stage.row.known &&
    last.row.subject === stage.row.subject &&
    last.row.title === stage.row.title
  );
}

/**
 * Every stage as a row. Neighbors all over, or all ahead, that share a title and no closer parts are
 * one, so a list never says the same name over and over.
 */
export function toStageRows({
  cards,
  hasSubjects,
  items,
  stages,
  startedItemIds,
}: {
  cards: StageCards;
  hasSubjects: boolean;
  items: readonly PathItem[];
  stages: readonly Stage<PathItem>[];
  startedItemIds: ReadonlySet<string>;
}): GoalStageRow[] {
  const next = findNextItem(items);
  const listed: ListedStage[] = [];

  for (const stage of listNumberedStages(stages)) {
    const { id, number } = stage;
    const view = toStageView({ cards, isExam: hasSubjects, next, stage });

    const added = {
      isSettled: isSettled({ stage, startedItemIds }),
      row: { ...view, id, lastNumber: number, number },
    };

    const last = listed.at(-1);

    if (last && isSameRun(last, added)) {
      last.row = {
        ...last.row,
        closer: added.row.closer,
        lastNumber: number,
        lessonsDone: last.row.lessonsDone + added.row.lessonsDone,
        lessonsTotal: last.row.lessonsTotal + added.row.lessonsTotal,
      };
    } else {
      listed.push(added);
    }
  }

  return listed.map(({ row }) => row);
}

/** An exam's subjects, or a plan's modules, in its own order, each with the path's lessons in it. */
export function groupBySubject({
  graph,
  items,
}: {
  graph: PlanGraph;
  items: readonly PathItem[];
}): { items: PathItem[]; name: string }[] {
  const subjects = subjectsBySkill(graph);
  const lessons = items.filter((item) => isPathLesson(item));
  const own = Map.groupBy(lessons, (item) => getItemSubject({ item, subjects }));

  const names = new Set([
    ...graph.skills.flatMap(({ skillId }) => subjects.get(skillId)?.area || []),
    ...own.keys(),
  ]);

  return [...names].flatMap((name) => {
    const rows = name ? own.get(name) : undefined;
    return name && rows ? [{ items: rows, name }] : [];
  });
}
