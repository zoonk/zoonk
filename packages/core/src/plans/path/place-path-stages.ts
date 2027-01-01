import { type ChapterMoves } from "./chapter-moves";
import { type ChapterLesson, type ChapterOrder } from "./chapter-turns";
import { type PathStage, cutPathStages } from "./cut-path-stages";
import { type OpenStage } from "./fill-open-stage";
import { type SavedStop } from "./opening-chapters";
import { type CutCloser } from "./path-closers";
import { type CloserKind, type PathItem, isCloser } from "./path-item";
import { isStandIn } from "./plan-item-rules";
import { isReached } from "./saved-groups";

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

    // The call the learner owes for stages they finished stays with them.
    const owed = isCloser(item) && isReached({ status: saved[index - 1]?.status ?? "todo" });
    const released = releasesStages && !owed && !isReached({ started, status });
    const stageId = released ? null : item.stageId;

    if (isCloser(item)) {
      if (released) {
        return [];
      }

      const firstLessonKey = item.facts?.firstLessonKey;

      return firstLessonKey
        ? [{ firstLessonKey, key, kind: item.kind, stageId, started, status }]
        : [];
    }

    const round = roundOf(item);

    const lesson = toCutLesson({
      ...item,
      round,
      stageId,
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
}): OpenStage | null {
  const lessons = saved.filter((item) => !isCloser(item));
  const isStarted = ({ id }: PathItem) => id !== null && startedItemIds.has(id);
  const id = lessons.findLast((item) => item.status === "done" || isStarted(item))?.stageId ?? null;
  const own = lessons.filter((item) => item.stageId === id);
  const left = own.filter((item) => item.status === "todo" && !isStarted(item));
  const room = left.reduce((total, item) => total + (item.lessons ?? 1), 0);

  return id !== null && room > 0 ? { id, room } : null;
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
  chapterMoves,
  coursePlaces,
  lastStage = 0,
  lessons,
  oneFight,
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
  chapterMoves?: ChapterMoves;
  coursePlaces?: ReadonlyMap<string, number>;
  lastStage?: number;
  lessons: readonly BuiltLesson[];
  oneFight?: boolean;
  openingKey?: string | null;
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  /** The learner is moving chapters: what they haven't reached leaves the stage that held it. */
  releasesStages?: boolean;
  roundOf: (item: PathItem) => number;
  saved: readonly PathItem[];
  startedItemIds?: ReadonlySet<string>;
  studiedSkillIds?: ReadonlySet<string>;
  unitCallMinutes?: number;
}): { items: PathItem[]; lastStage: number } {
  const courseLevels = lessons.some((lesson) => lesson.courseLevel !== undefined);

  const { maxStage, stages } = cutPathStages({
    chapterMoves,
    coursePlaces,
    items: lessons.map((lesson) => toCutLesson(lesson)),
    maxStage: lastStage,
    oneFight,
    openStage: releasesStages ? findOpenStage({ saved, startedItemIds }) : null,
    openingKey,
    order,
    prerequisites,
    saved: toSavedStops({ courseLevels, releasesStages, roundOf, saved, startedItemIds }),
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
