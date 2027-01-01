import { type CourseLevel } from "@zoonk/db";
import { getBandRank } from "../../learner/placement/placement-graph";
import { type PlanOperation } from "../plan-contract";
import { type ChapterLesson } from "./chapter-turns";
import { type ChapterMove, type PlanSettings } from "./plan-state";
import { type PlannerLesson, getLessonKey } from "./plan-units";

type MovedLesson = Pick<ChapterLesson, "chapterId" | "key" | "skillId" | "status">;

export type ChapterMoves = {
  bands: ReadonlyMap<string, CourseLevel>;
  /** The keys of lessons that hold their place whatever moves: a script's reading lessons. */
  held: ReadonlySet<string>;
  moves: readonly ChapterMove[];
};

/**
 * A reading lesson builds on the signs of the ones before it, so it stays when its chapter goes
 * ahead, waits or leaves the plan.
 */
export function listHeldKeys(
  lessons: readonly Pick<PlannerLesson, "lessonId" | "reading">[],
): Set<string> {
  return new Set(
    lessons.flatMap((lesson) => (lesson.reading ? [getLessonKey(lesson.lessonId)] : [])),
  );
}

export function readChapterMoves({
  bands = new Map(),
  lessons,
  settings,
}: {
  bands?: ReadonlyMap<string, CourseLevel>;
  lessons: readonly Pick<PlannerLesson, "lessonId" | "reading">[];
  settings: Pick<PlanSettings, "chapterMoves">;
}): ChapterMoves {
  return { bands, held: listHeldKeys(lessons), moves: settings.chapterMoves ?? [] };
}

/** A lesson the learner finished, passed over or opened since keeps its place: the rest moves. */
function isUntouched({
  item,
  started,
}: {
  item: MovedLesson;
  started: ReadonlySet<string>;
}): boolean {
  return item.status === "todo" && !started.has(item.key);
}

/**
 * A lesson that was already open when the learner moved chapters waits, or leaves, with its own.
 */
export function holdsPlace({
  settings: { chaptersMovedAt },
  startedAt,
}: {
  settings: Pick<PlanSettings, "chaptersMovedAt">;
  startedAt: Date | null;
}): boolean {
  return !chaptersMovedAt || (startedAt !== null && startedAt > new Date(chaptersMovedAt));
}

/**
 * Whether a move takes a lesson. One that names its chapter takes only that one, which a move of the
 * topics it teaches leaves alone.
 */
export function createMoveMatch(moves: readonly ChapterMove[]) {
  const named = new Set(moves.flatMap((move) => move.chapterId ?? []));

  return (move: ChapterMove, item: Pick<MovedLesson, "chapterId" | "skillId">): boolean =>
    move.chapterId
      ? item.chapterId === move.chapterId
      : move.skillIds.includes(item.skillId ?? "") && !named.has(item.chapterId ?? "");
}

export function listMovedSkills({
  moves,
  to,
}: Pick<ChapterMoves, "moves"> & { to: ChapterMove["to"] }): Set<string> {
  return new Set(moves.flatMap((move) => (move.to === to ? move.skillIds : [])));
}

/**
 * The learner's own order of chapters, over the one the plan worked out: a chapter they asked for
 * next comes before every other lesson to do, the rest of the one they're in included, one they
 * added back comes after that rest, and one put off ends its level. The last ask leads.
 */
function orderMovedChapters<Item extends MovedLesson>({
  bands,
  held,
  items,
  moves,
  started,
}: ChapterMoves & { items: readonly Item[]; started: ReadonlySet<string> }): Item[] {
  const takes = createMoveMatch(moves);

  const listMoved = (isWanted: (move: ChapterMove) => boolean) =>
    moves
      .filter((move) => isWanted(move))
      .flatMap((move) =>
        items.filter(
          (item) => takes(move, item) && !held.has(item.key) && isUntouched({ item, started }),
        ),
      );

  const next = listMoved(({ afterCurrent, to }) => to === "next" && !afterCurrent);
  const addedBack = listMoved(({ afterCurrent, to }) => to === "next" && afterCurrent === true);
  const later = listMoved(({ to }) => to === "later");

  if (next.length + addedBack.length + later.length === 0) {
    return [...items];
  }

  const moving = new Set([...next, ...addedBack, ...later]);
  const staying = items.filter((item) => !moving.has(item));

  const rankOf = ({ skillId }: Item) => {
    const band = bands.get(skillId ?? "");
    return band === undefined ? Infinity : getBandRank(band);
  };

  const withLater = later.reduce(
    (path, item) => path.toSpliced(findBandEnd({ path, rank: rankOf(item), rankOf }), 0, item),
    staying,
  );

  const untouched = withLater.findIndex((item) => isUntouched({ item, started }));
  const first = untouched === -1 ? withLater.length : untouched;
  const current = withLater[first - 1]?.chapterId;
  const waiting = withLater.slice(first);
  const ownEnd = waiting.findIndex((item) => item.chapterId !== current);
  const rest = waiting.splice(0, ownEnd === -1 ? waiting.length : ownEnd);

  return [
    ...withLater.slice(0, first),
    ...next,
    ...rest,
    // The chapter they're in can be one they added back earlier.
    ...addedBack.toSorted(
      (one, other) => Number(other.chapterId === current) - Number(one.chapterId === current),
    ),
    ...waiting,
  ];
}

/** The path in the learner's order, with the topics they asked for next, which wait for nothing. */
export function moveChapters<Item extends MovedLesson>({
  chapterMoves,
  items,
  started,
}: {
  chapterMoves?: ChapterMoves;
  items: readonly Item[];
  started: ReadonlySet<string>;
}): { ahead: ReadonlySet<string>; items: Item[] } {
  if (!chapterMoves || chapterMoves.moves.length === 0) {
    return { ahead: new Set(), items: [...items] };
  }

  return {
    ahead: listMovedSkills({ moves: chapterMoves.moves, to: "next" }),
    items: orderMovedChapters({ ...chapterMoves, items, started }),
  };
}

/** A chapter the learner took out keeps its lessons on the path, passed over, to be added back. */
export function leaveOutChapters<Item extends MovedLesson>({
  chapterMoves: { held, moves },
  items,
  started,
}: {
  chapterMoves: ChapterMoves;
  items: readonly Item[];
  started: ReadonlySet<string>;
}): Item[] {
  const takes = createMoveMatch(moves);
  const out = moves.filter((move) => move.to === "out");

  return items.map((item) =>
    out.some((move) => takes(move, item)) && !held.has(item.key) && isUntouched({ item, started })
      ? { ...item, status: "skipped" as const }
      : item,
  );
}

/** A chapter the learner left out and now moves has its lessons to do again. */
export function bringBackMoved<Item extends Pick<MovedLesson, "chapterId" | "skillId" | "status">>({
  item,
  moving = [],
}: {
  item: Item;
  moving?: readonly ChapterMove[];
}): Item {
  const takes = createMoveMatch(moving);

  return item.status === "skipped" && moving.some((move) => takes(move, item))
    ? { ...item, status: "todo" as const }
    : item;
}

function findBandEnd<Item>({
  path,
  rank,
  rankOf,
}: {
  path: readonly Item[];
  rank: number;
  rankOf: (item: Item) => number;
}): number {
  return path.findLastIndex((item) => rankOf(item) <= rank) + 1;
}

/** The newest ask about a chapter replaces the one before it, and leads the ones still waiting. */
export function addChapterMoves({
  added,
  moves,
}: {
  added: readonly ChapterMove[];
  moves: readonly ChapterMove[];
}): ChapterMove[] {
  return [
    ...added.map(({ afterCurrent, chapterId, skillIds, to }) => ({
      ...(afterCurrent && { afterCurrent }),
      ...(chapterId && { chapterId }),
      skillIds: [...skillIds],
      to,
    })),
    ...dropMovedSkills({
      moves: moves.filter(
        (move) => !move.chapterId || !added.some(({ chapterId }) => chapterId === move.chapterId),
      ),
      skillIds: added.flatMap((move) => (move.chapterId ? [] : move.skillIds)),
    }),
  ];
}

/** A move that names its chapter stays: it isn't about every chapter that teaches those topics. */
export function dropMovedSkills({
  moves,
  skillIds,
}: {
  moves: readonly ChapterMove[];
  skillIds: readonly string[];
}): ChapterMove[] {
  return moves.flatMap((move) => {
    if (move.chapterId) {
      return [move];
    }

    const kept = move.skillIds.filter((id) => !skillIds.includes(id));
    return kept.length > 0 ? [{ ...move, skillIds: kept }] : [];
  });
}

export function listAskedMoves(operations: readonly PlanOperation[]) {
  return operations.flatMap((operation) =>
    operation.kind === "moveChapters" ? operation.moves : [],
  );
}

/** What a change moves, or undefined for a change that moves no chapter. */
export function getMovingChapters(
  operations: readonly PlanOperation[],
): readonly ChapterMove[] | undefined {
  const moves = listAskedMoves(operations);
  return moves.length > 0 ? moves : undefined;
}
