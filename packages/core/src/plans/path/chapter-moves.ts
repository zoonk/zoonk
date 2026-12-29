import { type CourseLevel } from "@zoonk/db";
import { getBandRank } from "../../learner/placement/placement-graph";
import { type PlanOperation } from "../plan-contract";
import { type ChapterLesson } from "./chapter-turns";
import { type ChapterMove, type PlanSettings } from "./plan-state";
import { type PlannerLesson, getLessonKey } from "./plan-units";

type MovedLesson = Pick<ChapterLesson, "key" | "skillId" | "status">;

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

/** A lesson that was already open when the learner moved chapters waits, or leaves, with its own. */
export function holdsPlace({
  settings: { chaptersMovedAt },
  startedAt,
}: {
  settings: Pick<PlanSettings, "chaptersMovedAt">;
  startedAt: Date | null;
}): boolean {
  return !chaptersMovedAt || (startedAt !== null && startedAt > new Date(chaptersMovedAt));
}

export function listMovedSkills({
  moves,
  to,
}: Pick<ChapterMoves, "moves"> & { to: ChapterMove["to"] }): Set<string> {
  return new Set(moves.flatMap((move) => (move.to === to ? move.skillIds : [])));
}

/**
 * The learner's own order of chapters, over the one the plan worked out: a chapter they asked for
 * next comes before every other lesson to do, the rest of the one they're in included, and one put
 * off ends its level. The last ask leads.
 */
function orderMovedChapters<Item extends MovedLesson>({
  bands,
  held,
  items,
  moves,
  started,
}: ChapterMoves & { items: readonly Item[]; started: ReadonlySet<string> }): Item[] {
  const listMoved = (to: ChapterMove["to"]) =>
    moves
      .filter((move) => move.to === to)
      .flatMap(({ skillIds }) =>
        items.filter(
          (item) =>
            skillIds.includes(item.skillId ?? "") &&
            !held.has(item.key) &&
            isUntouched({ item, started }),
        ),
      );

  const next = listMoved("next");
  const later = listMoved("later");

  if (next.length + later.length === 0) {
    return [...items];
  }

  const moving = new Set([...next, ...later]);
  const staying = items.filter((item) => !moving.has(item));

  const rankOf = ({ skillId }: Item) => {
    const band = bands.get(skillId ?? "");
    return band === undefined ? Infinity : getBandRank(band);
  };

  const withLater = later.reduce(
    (path, item) => path.toSpliced(findBandEnd({ path, rank: rankOf(item), rankOf }), 0, item),
    staying,
  );

  const first = withLater.findIndex((item) => isUntouched({ item, started }));
  return withLater.toSpliced(first === -1 ? withLater.length : first, 0, ...next);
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
  const out = listMovedSkills({ moves, to: "out" });

  return items.map((item) =>
    out.has(item.skillId ?? "") && !held.has(item.key) && isUntouched({ item, started })
      ? { ...item, status: "skipped" as const }
      : item,
  );
}

/** A chapter the learner left out and now moves has its lessons to do again. */
export function bringBackMoved<Item extends Pick<MovedLesson, "skillId" | "status">>({
  item,
  movingSkillIds,
}: {
  item: Item;
  movingSkillIds?: ReadonlySet<string>;
}): Item {
  return item.status === "skipped" && movingSkillIds?.has(item.skillId ?? "")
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
    ...added.map(({ skillIds, to }) => ({ skillIds: [...skillIds], to })),
    ...dropMovedSkills({ moves, skillIds: added.flatMap((move) => move.skillIds) }),
  ];
}

export function dropMovedSkills({
  moves,
  skillIds,
}: {
  moves: readonly ChapterMove[];
  skillIds: readonly string[];
}): ChapterMove[] {
  return moves.flatMap((move) => {
    const kept = move.skillIds.filter((id) => !skillIds.includes(id));
    return kept.length > 0 ? [{ ...move, skillIds: kept }] : [];
  });
}

/** The chapters a change moves, in the order the learner named them. */
export function listAskedMoves(operations: readonly PlanOperation[]) {
  return operations.flatMap((operation) =>
    operation.kind === "moveChapters" ? operation.moves : [],
  );
}

/** The topics a change moves, or undefined for a change that moves no chapter. */
export function getMovingSkillIds(operations: readonly PlanOperation[]): Set<string> | undefined {
  const moves = listAskedMoves(operations);

  return moves.length > 0 ? new Set(moves.flatMap((move) => move.skillIds)) : undefined;
}
