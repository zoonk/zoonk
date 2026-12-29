import "server-only";
import { loadChapterTitles } from "../_utils/plan-view";
import { type PlanOperation } from "../plan-contract";
import { listAskedMoves } from "./chapter-moves";
import { chapterKey } from "./chapter-turns";
import { type ChaptersMoved } from "./path-effect-contract";
import { type PathItem } from "./path-item";
import { LEARN_KINDS } from "./plan-item-rules";

type PathRow = Pick<PathItem, "chapterId" | "key" | "kind" | "skillId" | "status" | "title">;

type MovedPath = { heldKeys: ReadonlySet<string>; items: readonly PathRow[] };

/** The lessons of each chapter that can still move, in path order. */
function listOpenChapters({ heldKeys, items }: MovedPath): Map<string, PathRow[]> {
  return Map.groupBy(
    items.filter(
      (item) => LEARN_KINDS.has(item.kind) && item.status === "todo" && !heldKeys.has(item.key),
    ),
    chapterKey,
  );
}

function listTopics(chapters: ReadonlyMap<string, PathRow[]>) {
  return new Set([...chapters.values()].flat().map((row) => row.skillId));
}

/**
 * What a change of the chapters' order does, read from the path before and after it, so the card
 * never names a move the path didn't make. Null for a change that moves no chapter.
 */
export async function readChaptersMoved({
  after,
  before,
  operations,
}: {
  after: MovedPath;
  before: MovedPath;
  operations: readonly PlanOperation[];
}): Promise<ChaptersMoved | null> {
  const moves = listAskedMoves(operations);

  if (moves.length === 0) {
    return null;
  }

  const [was, now] = [listOpenChapters(before), listOpenChapters(after)];
  const [wasNext] = was.keys();
  const [nowNext] = now.keys();
  const nextStays = wasNext !== undefined && wasNext === nowNext;
  const nextTopics = new Set(nextStays ? now.get(nowNext)?.map((row) => row.skillId) : []);

  const [topicsBefore, topicsNow] = [listTopics(was), listTopics(now)];

  /** The chapters asked to go one way that did: one that was next and still is moved nowhere. */
  const listMoved = (to: (typeof moves)[number]["to"]) =>
    moves.filter(({ skillIds, to: place }) => {
      const leaves = skillIds.some((id) => topicsBefore.has(id) && !topicsNow.has(id));
      const moved = skillIds.some((id) => topicsNow.has(id) && !nextTopics.has(id));
      return place === to && (to === "out" ? leaves : moved);
    });

  const [asked, later, out] = [listMoved("next"), listMoved("later"), listMoved("out")];
  const moved = new Set([...asked, ...later, ...out].flatMap((move) => move.skillIds));
  const staying = [...now].filter(([, rows]) => rows.some((row) => !moved.has(row.skillId ?? "")));
  const newNext = asked.length > 0 || nextStays ? [] : staying.slice(0, 1);
  const interrupted = nextStays ? [] : staying.filter(([key]) => key === wasNext);

  const titles = await loadChapterTitles(
    [...newNext, ...interrupted].flatMap(([, rows]) => rows[0]?.chapterId ?? []),
  );

  const toNames = (chapters: typeof staying) =>
    chapters.flatMap(([, [row]]) => (row ? [titles.get(row.chapterId ?? "") ?? row.title] : []));

  const toTitles = (named: typeof moves) => [...new Set(named.map((move) => move.title))];

  return {
    next: [...toTitles(asked), ...toNames(newNext)],
    out: toTitles(out),
    waiting: [...toNames(interrupted), ...toTitles(later)],
  };
}
