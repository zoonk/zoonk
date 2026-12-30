import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { type PathStage, cutPathStages } from "./cut-path-stages";
import { type SavedStop } from "./opening-chapters";
import { type CutCloser } from "./path-closers";
import { type CloserKind, type PathItem, isCloser } from "./path-item";
import { isStandIn } from "./plan-item-rules";

export type BuiltLesson = PathItem & Pick<ChapterLesson, "courseLevel" | "round">;

type CutLesson = BuiltLesson & { offset?: number };
type CutPathStage = PathStage<CutLesson>;

function toCutLesson(lesson: BuiltLesson): CutLesson {
  return isStandIn(lesson)
    ? { ...lesson, lessons: lesson.lessons ?? 1, offset: lesson.facts?.offset }
    : { ...lesson, lessons: null };
}

function toSavedStops({
  courseLevels,
  roundOf,
  saved,
  startedItemIds,
}: {
  courseLevels: boolean;
  roundOf: (item: PathItem) => number;
  saved: readonly PathItem[];
  startedItemIds: ReadonlySet<string>;
}): SavedStop[] {
  return saved.flatMap((item): SavedStop[] => {
    const started = item.id !== null && startedItemIds.has(item.id);
    const { key, stageId, status } = item;

    if (isCloser(item)) {
      const firstLessonKey = item.facts?.firstLessonKey;

      return firstLessonKey
        ? [{ firstLessonKey, key, kind: item.kind, stageId, started, status }]
        : [];
    }

    const round = roundOf(item);
    const lesson = toCutLesson({ ...item, round, ...(courseLevels && { courseLevel: round }) });

    return [{ ...lesson, kind: "lesson", started }];
  });
}

/** A call under way or over keeps the unit it was about. */
function toCloserItem({
  closer,
  previous,
  stageId,
  startedItemIds,
  unitCallMinutes,
}: {
  closer: CutCloser;
  previous: PathItem | undefined;
  stageId: number | null;
  startedItemIds: ReadonlySet<string>;
  unitCallMinutes: number | undefined;
}): PathItem {
  const { firstLessonKey, key } = closer;
  const kind: CloserKind = closer.kind;
  const isBegun = previous?.status === "done" || startedItemIds.has(previous?.id ?? "");

  return {
    chapterId: (isBegun && previous?.chapterId) || closer.chapterId,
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
    stageId,
    status: closer.status,
    title: "",
  };
}

export function placePathStages({
  lastStage = 0,
  lessons,
  oneFight,
  openingKey,
  order,
  prerequisites,
  roundOf,
  saved,
  startedItemIds = new Set(),
  studiedSkillIds,
  unitCallMinutes,
}: {
  lastStage?: number;
  lessons: readonly BuiltLesson[];
  oneFight?: boolean;
  openingKey?: string | null;
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  roundOf: (item: PathItem) => number;
  saved: readonly PathItem[];
  startedItemIds?: ReadonlySet<string>;
  studiedSkillIds?: ReadonlySet<string>;
  unitCallMinutes?: number;
}): { items: PathItem[]; lastStage: number } {
  const courseLevels = lessons.some((lesson) => lesson.courseLevel !== undefined);

  const { maxStage, stages } = cutPathStages({
    items: lessons.map((lesson) => toCutLesson(lesson)),
    maxStage: lastStage,
    oneFight,
    openingKey,
    order,
    prerequisites,
    saved: toSavedStops({ courseLevels, roundOf, saved, startedItemIds }),
    studiedSkillIds,
  });

  const previous = new Map(saved.map((item) => [item.key, item]));
  const carried = new Set(stages.flatMap(({ closer }) => closer?.savedKey ?? []));

  const items = stages.flatMap(({ closer, id: stageId, items: rows }) => [
    ...rows.map(({ courseLevel: _level, offset, round: _round, ...row }): PathItem => ({
      ...row,
      facts: offset === undefined ? row.facts : { ...row.facts, offset },
      // A topic cut into slices is several rows, and only one of them is the row it was saved as.
      id: previous.get(row.key)?.id ?? null,
      stageId,
    })),
    ...(closer
      ? [
          toCloserItem({
            closer,
            previous: findSavedCloser({ carried, closer, previous }),
            stageId,
            startedItemIds,
            unitCallMinutes,
          }),
        ]
      : []),
  ]);

  return { items, lastStage: maxStage };
}

/** Its own row, unless that row went with the group it was saved in. */
function findSavedCloser({
  carried,
  closer: { key, savedKey },
  previous,
}: {
  carried: ReadonlySet<string>;
  closer: NonNullable<CutPathStage["closer"]>;
  previous: ReadonlyMap<string, PathItem>;
}): PathItem | undefined {
  return savedKey || !carried.has(key) ? previous.get(savedKey ?? key) : undefined;
}
