import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterMoves } from "./chapter-moves";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { cutPathStages } from "./cut-path-stages";
import { isReached } from "./keep-stages";
import { type Closer, type SavedStop } from "./opening-chapters";
import { type CloserKind, type PathItem, isCloser } from "./path-item";
import { isStandIn } from "./plan-item-rules";

export type BuiltLesson = PathItem & Pick<ChapterLesson, "courseLevel" | "round">;

type CutLesson = BuiltLesson & { offset?: number };
type CutBlock = ReturnType<typeof cutPathStages<CutLesson>>["blocks"][number];

function toCutLesson(lesson: BuiltLesson): CutLesson {
  return isStandIn(lesson)
    ? { ...lesson, lessons: lesson.lessons ?? 1, offset: lesson.facts?.offset }
    : { ...lesson, lessons: null };
}

/** A closer from before stages: it's matched to its new place by the lesson it came after. */
function isUnplaced(item: PathItem): boolean {
  return isCloser(item) && !item.facts?.firstLessonKey;
}

function toSavedStops({
  courseLevels,
  releasesStages,
  roundOf,
  saved,
  startedItemIds,
}: {
  courseLevels: boolean;
  releasesStages: boolean;
  roundOf: (item: PathItem) => number;
  saved: readonly PathItem[];
  startedItemIds: ReadonlySet<string>;
}): SavedStop[] {
  return saved.flatMap((item, index): SavedStop[] => {
    const started = item.id !== null && startedItemIds.has(item.id);
    const { key, status } = item;

    // The call a finished chapter still owes stays with it.
    const owed = isCloser(item) && isReached({ status: saved[index - 1]?.status ?? "todo" });
    const released = releasesStages && !owed && !isReached({ started, status });
    const stage = released ? null : item.stage;

    if (isCloser(item)) {
      const firstLessonKey = item.facts?.firstLessonKey;

      return firstLessonKey
        ? [{ firstLessonKey, key, kind: item.kind, stage, started, status }]
        : [];
    }

    const round = roundOf(item);

    const lesson = toCutLesson({
      ...item,
      round,
      stage,
      ...(courseLevels && { courseLevel: round }),
    });

    return [{ ...lesson, kind: "lesson", started }];
  });
}

/** The last stage the learner began and hadn't finished. */
function findOpenStage({
  saved,
  startedItemIds,
}: {
  saved: readonly PathItem[];
  startedItemIds: ReadonlySet<string>;
}): number | null {
  const lessons = saved.filter((item) => !isCloser(item));

  const began = lessons.findLast(
    ({ id, status }) => status === "done" || (id !== null && startedItemIds.has(id)),
  );

  const stage = began?.stage ?? null;
  return lessons.some((item) => item.stage === stage && item.status === "todo") ? stage : null;
}

function findAnchor({
  index,
  placed,
  saved,
}: {
  index: number;
  placed: ReadonlyMap<string, CutBlock>;
  saved: readonly PathItem[];
}): CutBlock | undefined {
  const before = saved.slice(0, index).findLast((item) => !isCloser(item) && placed.has(item.key));
  return before && placed.get(before.key);
}

/** Of the closers from before stages that land on one end, the one still owed decides it. */
function settleLanded(landed: readonly PathItem[]): PathItem | undefined {
  return (
    landed.find((item) => item.status === "todo") ??
    landed.find((item) => item.status === "skipped") ??
    landed.at(-1)
  );
}

/**
 * Where each closer from before stages went: a fight to the end of the stage that holds the last
 * lesson before it, a call to its unit's end. Two fights that land on one stage leave it won only
 * when both were.
 */
function placeOldClosers({
  blocks,
  saved,
}: {
  blocks: readonly CutBlock[];
  saved: readonly PathItem[];
}): Map<string, PathItem> {
  const placed = new Map(blocks.flatMap((block) => block.items.map((item) => [item.key, block])));

  const landed = saved.flatMap((item, index) => {
    const anchor = isUnplaced(item) ? findAnchor({ index, placed, saved }) : undefined;
    const unit = anchor?.items[0] && chapterKey(anchor.items[0]);

    const end = blocks.findLast(({ closer, items, stage }) =>
      closer?.kind === "boss"
        ? anchor && stage === anchor.stage
        : closer?.kind === "checkpoint" && items[0] && chapterKey(items[0]) === unit,
    )?.closer;

    const studiedPast = saved
      .slice(index)
      .some((later) => !isCloser(later) && isWorkFinished(later.status));

    // A unit studied past its call long ago isn't asked for again.
    const status =
      end?.kind === "checkpoint" && item.status === "todo" && studiedPast
        ? end.status
        : item.status;

    return end ? [{ item: { ...item, status }, key: end.key }] : [];
  });

  return new Map(
    [...Map.groupBy(landed, ({ key }) => key)].flatMap(([key, own]) => {
      const item = settleLanded(own.map((row) => row.item));
      return item ? [[key, item] as const] : [];
    }),
  );
}

/** The fight from before stages that covered each lesson: the first one saved after it. */
function listCoveringFights(saved: readonly PathItem[]): Map<string, PathItem> {
  const covering = new Map<string, PathItem>();
  const waiting: string[] = [];

  for (const item of saved) {
    if (!isCloser(item)) {
      waiting.push(item.key);
    } else if (item.kind === "boss" && isUnplaced(item)) {
      for (const key of waiting.splice(0)) {
        covering.set(key, item);
      }
    }
  }

  return covering;
}

/**
 * A stage cut from studied lessons that a fight from before stages covered, and that no old fight
 * landed on, takes that fight's result: won when every fight covering it was, and otherwise put
 * off, open to win, rather than sent back to.
 */
function coverNewFights({
  blocks,
  landed,
  saved,
}: {
  blocks: readonly CutBlock[];
  landed: ReadonlyMap<string, PathItem>;
  saved: readonly PathItem[];
}): [string, PathItem][] {
  const covering = listCoveringFights(saved);

  return [...Map.groupBy(blocks, (block) => block.stage)].flatMap(([, own]) => {
    const end = own.at(-1)?.closer;
    const lessons = own.flatMap((block) => block.items);
    const fights = [...new Set(lessons.flatMap((lesson) => covering.get(lesson.key) ?? []))];
    const last = fights.at(-1);

    if (
      !last ||
      end?.kind !== "boss" ||
      landed.has(end.key) ||
      lessons.some((lesson) => lesson.status === "todo") ||
      !lessons.some((lesson) => lesson.status === "done")
    ) {
      return [];
    }

    const won = fights.every((fight) => isWorkFinished(fight.status));
    const status = won ? "done" : "skipped";

    return [[end.key, { ...last, completedAt: won ? last.completedAt : null, id: null, status }]];
  });
}

function toCloserItem({
  chapterId,
  closer,
  previous,
  stage,
  unitCallMinutes,
}: {
  chapterId: string | null;
  closer: Closer;
  previous: PathItem | undefined;
  stage: number | null;
  unitCallMinutes: number | undefined;
}): PathItem {
  const { firstLessonKey, key } = closer;
  const kind: CloserKind = closer.kind;

  return {
    chapterId: kind === "checkpoint" ? chapterId : null,
    completedAt: previous?.completedAt ?? null,
    facts: {
      firstLessonKey,
      ...(kind === "checkpoint" &&
        unitCallMinutes && { unitCall: previous?.facts?.unitCall ?? { minutes: unitCallMinutes } }),
    },
    id: previous?.id ?? null,
    key,
    kind,
    lessonId: null,
    lessons: null,
    skillId: null,
    stage,
    status: closer.status,
    title: "",
  };
}

export function placePathStages({
  chapterMoves,
  coursePlaces,
  lastStage = 0,
  lessons,
  oneStage,
  openingKey,
  order,
  prerequisites,
  releasesStages = false,
  roundOf,
  saved,
  startedItemIds = new Set(),
  studiedSkillIds,
  unitCallMinutes,
}: {
  lastStage?: number;
  lessons: readonly BuiltLesson[];
  oneStage?: boolean;
  openingKey?: string | null;
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  roundOf: (item: PathItem) => number;
  saved: readonly PathItem[];
  startedItemIds?: ReadonlySet<string>;
  studiedSkillIds?: ReadonlySet<string>;
  unitCallMinutes?: number;
  chapterMoves?: ChapterMoves;
  coursePlaces?: ReadonlyMap<string, number>;
  /** The learner is moving chapters: what they haven't reached leaves the stage that held it. */
  releasesStages?: boolean;
}): { items: PathItem[]; lastStage: number } {
  const courseLevels = lessons.some((lesson) => lesson.courseLevel !== undefined);

  const { blocks, maxStage } = cutPathStages({
    chapterMoves,
    coursePlaces,
    items: lessons.map((lesson) => toCutLesson(lesson)),
    maxStage: lastStage,
    oneStage,
    openStage: releasesStages ? findOpenStage({ saved, startedItemIds }) : null,
    openingKey,
    order,
    prerequisites,
    saved: toSavedStops({ courseLevels, releasesStages, roundOf, saved, startedItemIds }),
    studiedSkillIds,
  });

  const previous = new Map(saved.map((item) => [item.key, item]));
  const landed = placeOldClosers({ blocks, saved });
  const oldClosers = new Map([...landed, ...coverNewFights({ blocks, landed, saved })]);

  const items = blocks.flatMap(({ closer, items: rows, stage }) => {
    const old = closer && oldClosers.get(closer.key);

    return [
      ...rows.map(({ courseLevel: _level, offset, round: _round, ...row }): PathItem => ({
        ...row,
        facts: offset === undefined ? row.facts : { ...row.facts, offset },
        // A topic cut into slices is several rows, and only one of them is the row it was saved as.
        id: previous.get(row.key)?.id ?? null,
        stage,
      })),
      ...(closer
        ? [
            toCloserItem({
              chapterId: rows[0]?.chapterId ?? null,
              closer: { ...closer, status: old?.status ?? closer.status },
              previous: old ?? previous.get(closer.key),
              stage,
              unitCallMinutes,
            }),
          ]
        : []),
    ];
  });

  return { items, lastStage: maxStage };
}
