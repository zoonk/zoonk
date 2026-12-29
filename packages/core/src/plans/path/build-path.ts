import { readPlanItemFacts } from "../_utils/plan-item-facts";
import { isWorkFinished } from "../_utils/work-progress";
import { getKeptBaseChoices, withBaseChoices } from "../path/chosen-bases";
import { type PlanBase } from "../path/plan-bases";
import { LEARN_KINDS, isStandIn } from "../path/plan-item-rules";
import { type ExistingPlanItem } from "../path/plan-items";
import { type ChapterMove, type PlanGraph } from "../path/plan-state";
import { type QueueUnit } from "../path/plan-units";
import { type SameTitleLinks, withoutRepeatedLessons } from "../path/repeated-lessons";
import { bringBackMoved, leaveOutChapters, listHeldKeys, readChapterMoves } from "./chapter-moves";
import { getChapterOrder } from "./chapter-order";
import { type ChapterOrder } from "./chapter-turns";
import { joinSettled } from "./join-settled";
import { type LessonSubject, subjectsBySkill } from "./lesson-subject";
import { type PathItem, getItemKey, isCloser } from "./path-item";
import { type BuiltLesson, placePathStages } from "./place-path-stages";
import { putOpeningFirst } from "./start-lesson";
import { type TeachingInput, buildTeachingQueue } from "./teaching-queue";

export type BuildPathInput = Omit<TeachingInput, "items"> & {
  bases?: readonly Pick<PlanBase, "choices" | "known" | "skillId">[];
  /** By lesson key, its place in the course of a language learner who doesn't start from zero. */
  coursePlaces?: ReadonlyMap<string, number>;
  finishedLessons?: ReadonlyMap<string, Date>;
  heldLessonIds?: ReadonlySet<string>;
  items: readonly ExistingPlanItem[];
  /** The highest stage id the plan ever gave, so a new stage never takes an old one's. */
  lastStage?: number;
  /** The chapters a change being worked out moves; absent on every other build. */
  moving?: readonly ChapterMove[];
  quickLessons?: Parameters<typeof withBaseChoices>[0]["input"]["quickLessons"];
  sameTitleLinks?: SameTitleLinks;
  /** The plan gets its place in the course now, so what a stage held from before it falls in line. */
  settlesStart?: boolean;
  /** What the learner has open, which stays on the path until it's over. */
  startedItemIds?: ReadonlySet<string>;
  unitCallMinutes?: number;
  /** Of those, the ones that don't hold their place: they wait or leave with their chapter. */
  waitingItemIds?: ReadonlySet<string>;
};

export type BuiltPath = {
  graph: PlanGraph;
  /** The lessons a move of chapters leaves where they are (`listHeldKeys`). */
  heldKeys: ReadonlySet<string>;
  items: PathItem[];
  lastStage: number;
  settings: BuildPathInput["settings"];
};

type Teaching = {
  lessons: BuiltLesson[];
  openingKey?: string | null;
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  roundOf: (item: PathItem) => number;
};

/**
 * A saved checkpoint with neither fact is an older plan's weekly challenge, which has no place on
 * the path.
 */
function isRetired({ facts, kind }: Pick<PathItem, "facts" | "kind">): boolean {
  return kind === "checkpoint" && !facts?.unitCall && !facts?.firstLessonKey;
}

export function readPathItem(item: ExistingPlanItem): PathItem | null {
  const { chapterId, completedAt, id, kind, lessonId, skillId, stage, status } = item;
  const saved = readPlanItemFacts(item.facts);
  const facts = isStandIn(item) ? { ...saved, offset: saved?.offset ?? 0 } : saved;
  const identity = { chapterId, facts, id, kind, lessonId, skillId, stage };

  return isRetired(identity)
    ? null
    : {
        ...identity,
        completedAt,
        key: getItemKey(identity),
        lessons: item.lessons ?? null,
        status,
        title: item.titleSnapshot,
      };
}

function readSavedItems({ heldLessonIds, items, moving }: BuildPathInput): PathItem[] {
  return items.flatMap((saved) => {
    const read = readPathItem(saved);
    const item = read && bringBackMoved({ item: read, moving });
    const held = item?.lessonId && heldLessonIds?.has(item.lessonId);

    return item && !(held && !isWorkFinished(item.status)) ? [item] : [];
  });
}

function newItem(completedAt: Date | null) {
  return {
    completedAt,
    facts: null,
    id: null,
    lessons: null,
    stage: null,
    status: completedAt ? ("done" as const) : ("todo" as const),
  };
}

function toItem({
  finishedLessons,
  saved,
  subjects,
  unit,
}: Pick<BuildPathInput, "finishedLessons"> & {
  saved: ReadonlyMap<string, PathItem>;
  subjects: ReadonlyMap<string, LessonSubject>;
  unit: QueueUnit;
}): PathItem {
  const { chapterId, key, lessonId, skillId, title } = unit;
  const previous = saved.get(key) ?? newItem(finishedLessons?.get(lessonId ?? "") ?? null);
  const subject = skillId ? subjects.get(skillId) : undefined;
  const finished = isWorkFinished(previous.status);

  return {
    chapterId,
    completedAt: previous.completedAt,
    facts: (finished && previous.facts) || (subject ? { subject } : null),
    id: previous.id,
    key,
    kind: "lesson",
    lessonId,
    lessons: (finished ? previous.lessons : unit.lessons) ?? null,
    skillId,
    stage: previous.stage,
    status: previous.status,
    title,
  };
}

function createRoundOf({
  lessons,
  rounds,
  units,
}: Pick<BuildPathInput, "lessons"> & {
  rounds: ReadonlyMap<string, number>;
  units: readonly QueueUnit[];
}): Teaching["roundOf"] {
  const unitRounds = new Map(units.map((unit) => [unit.key, unit.round]));
  const courseRounds = new Map(lessons.map((row) => [row.lessonId, row.courseOrder?.round]));
  const chapterRounds = new Map(units.map((unit) => [unit.chapterId, unit.round]));

  return (item) =>
    unitRounds.get(item.key) ??
    courseRounds.get(item.lessonId ?? "") ??
    rounds.get(item.skillId ?? "") ??
    (item.chapterId ? chapterRounds.get(item.chapterId) : undefined) ??
    0;
}

function addChosenLessons({
  additions,
  lessons,
}: {
  additions: readonly PathItem[];
  lessons: readonly BuiltLesson[];
}): BuiltLesson[] {
  return additions.reduce<BuiltLesson[]>(
    (path, item) => {
      const last = path.findLastIndex((row) => row.chapterId === item.chapterId);
      const anchor = path[last] ?? path.at(-1);

      const added = {
        ...item,
        ...(anchor?.courseLevel !== undefined && { courseLevel: anchor.courseLevel }),
        round: anchor?.round ?? 0,
      };

      return path.toSpliced(last === -1 ? path.length : last + 1, 0, added);
    },
    [...lessons],
  );
}

function listHoldingItems({
  startedItemIds = new Set(),
  waitingItemIds = new Set(),
}: Pick<BuildPathInput, "startedItemIds" | "waitingItemIds">): Set<string> {
  return new Set(startedItemIds).difference(waitingItemIds);
}

function buildTeaching(input: BuildPathInput, saved: readonly PathItem[]): Teaching {
  const isExam = input.goal.kind === "exam";
  const selected = withBaseChoices({ choices: getKeptBaseChoices(input), input });
  const choices = input.settings.chapterLessons ?? [];
  const included = new Set(choices.flatMap((choice) => (choice.included ? choice.lessonIds : [])));

  const excluded = new Map(
    choices
      .filter((choice) => !choice.included)
      .map((choice) => [choice.chapterId, new Set(choice.lessonIds)]),
  );

  const isStarted = (item: PathItem) =>
    item.id !== null && Boolean(input.startedItemIds?.has(item.id));

  // The lesson written for the learner leads until they skip it.
  const leads = !saved.some(
    (item) => item.lessonId === input.startLessonId && item.status === "skipped",
  );

  // An instrument's course keeps its order, wherever the learner's level starts them.
  const keepsOrder = Boolean(input.graph.courseOutline?.instrument);
  const startLessonId = leads && !keepsOrder ? input.startLessonId : null;
  const additions = saved.filter((item) => item.lessonId && included.has(item.lessonId));
  const chosenKeys = new Set(additions.map((item) => item.key));
  const held = (lessonId: string | null) => lessonId !== null && input.heldLessonIds?.has(lessonId);
  const previous = new Map(saved.map((item) => [item.key, item]));

  const { ordered, prerequisites, rounds, units } = buildTeachingQueue({
    input: {
      ...selected,
      lessons: selected.lessons.filter((lesson) => !held(lesson.lessonId)),
      startLessonId,
    },
    preserveCourseOrder: !isExam,
  });

  const planned = new Set(input.graph.skills.map((skill) => skill.skillId));

  // A lesson under way stays until it's over, and a skipped one stays where it was for Add back
  // while the plan still covers its topic. One written for this person is in no course to come from.
  const settled = saved.filter(
    (item) =>
      LEARN_KINDS.has(item.kind) &&
      !chosenKeys.has(item.key) &&
      (isWorkFinished(item.status) ||
        isStarted(item) ||
        Boolean(item.facts?.firstStop) ||
        (item.status === "skipped" && planned.has(item.skillId ?? ""))),
  );

  const finishedIds = new Set(
    settled.filter((item) => isWorkFinished(item.status)).map((item) => item.id),
  );

  const unique = withoutRepeatedLessons({
    kept: input.items.filter((item) => finishedIds.has(item.id)),
    sameTitleLinks: input.sameTitleLinks ?? new Map(),
    units: putOpeningFirst({ lessonId: startLessonId, units }),
  });

  const subjects = subjectsBySkill(input.graph);

  const teach = unique.filter(
    (unit) =>
      !chosenKeys.has(unit.key) &&
      !(unit.chapterId && unit.lessonId && excluded.get(unit.chapterId)?.has(unit.lessonId)),
  );

  const roundOf = createRoundOf({ lessons: input.lessons, rounds, units: teach });

  const toLesson = (item: PathItem): BuiltLesson => {
    const round = roundOf(item);
    return { ...item, round, ...(input.graph.courseOutline && { courseLevel: round }) };
  };

  const taught = teach.map((unit) =>
    toItem({ finishedLessons: input.finishedLessons, saved: previous, subjects, unit }),
  );

  const used = new Set(taught.map((item) => item.id));

  const path = joinSettled({
    saved,
    settled: settled.filter((item) => !used.has(item.id)).map((item) => toLesson(item)),
    taught: taught.map((item) => toLesson(item)),
  });

  const [lead] = teach;
  const holding = listHoldingItems(input);

  const lessons = leaveOutChapters({
    chapterMoves: readChapterMoves(input),
    items: addChosenLessons({ additions, lessons: path }),
    started: new Set(saved.flatMap(({ id, key }) => (id && holding.has(id) ? [key] : []))),
  });

  return {
    lessons,
    openingKey: startLessonId && lead?.lessonId === startLessonId ? lead.key : null,
    order: getChapterOrder({
      goal: input.goal,
      graph: input.graph,
      prerequisites,
      settings: input.settings,
      skills: ordered,
    }),
    prerequisites,
    roundOf,
  };
}

function listStudiedSkills({
  items,
  lessons,
}: Pick<BuildPathInput, "lessons"> & { items: readonly PathItem[] }): Set<string> {
  const taught = new Map(lessons.map((lesson) => [lesson.lessonId, lesson.skillIds]));

  return new Set(
    items.flatMap((item) =>
      !isCloser(item) && isWorkFinished(item.status)
        ? [...(item.skillId ? [item.skillId] : []), ...(taught.get(item.lessonId ?? "") ?? [])]
        : [],
    ),
  );
}

/** An explanation with no graph holds the lessons it was written with. */
function keepSavedLessons(saved: readonly PathItem[]): Teaching {
  return {
    lessons: saved.filter((item) => item.kind === "lesson").map((item) => ({ ...item, round: 0 })),
    order: { kind: "explain" },
    prerequisites: new Map(),
    roundOf: () => 0,
  };
}

export function buildPath(input: BuildPathInput): BuiltPath {
  const saved = readSavedItems(input);

  const teaching =
    input.goal.kind === "explain" && input.graph.skills.length === 0
      ? keepSavedLessons(saved)
      : buildTeaching(input, saved);

  const { items, lastStage } = placePathStages({
    ...teaching,
    chapterMoves: readChapterMoves(input),
    coursePlaces: input.coursePlaces,
    lastStage: input.lastStage,
    // Only a company's plan ends inside its course: it's one short path to one need.
    oneStage: Boolean(input.graph.courseOutline?.endChapterId),
    releasesStages: input.moving !== undefined || input.settlesStart,
    saved: input.goal.kind === "explain" ? saved.filter((item) => !isCloser(item)) : saved,
    startedItemIds: listHoldingItems(input),
    studiedSkillIds: listStudiedSkills({
      items: [...saved, ...teaching.lessons],
      lessons: input.lessons,
    }),
    unitCallMinutes: input.unitCallMinutes,
  });

  return {
    graph: input.graph,
    heldKeys: listHeldKeys(input.lessons),
    items,
    lastStage,
    settings: input.settings,
  };
}
