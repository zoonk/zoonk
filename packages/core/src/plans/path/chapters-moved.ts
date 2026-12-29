import "server-only";
import { loadChapterTitles } from "../_utils/plan-view";
import { type PlanOperation } from "../plan-contract";
import { chapterKey } from "./chapter-turns";
import { type ChaptersMoved } from "./path-effect-contract";
import { type PathItem } from "./path-item";
import { LEARN_KINDS } from "./plan-item-rules";

type PathRow = Pick<PathItem, "chapterId" | "key" | "kind" | "skillId" | "status" | "title">;

type MovedPath = { heldKeys: ReadonlySet<string>; items: readonly PathRow[] };

/** The chapters with lessons to do, in path order: each once, however often the path returns to it. */
function listOpenChapters({ heldKeys, items }: MovedPath): Map<string, PathRow> {
  const open = items.filter(
    (item) => LEARN_KINDS.has(item.kind) && item.status === "todo" && !heldKeys.has(item.key),
  );

  const chapters = new Map<string, PathRow>();

  for (const item of open) {
    const key = chapterKey(item);

    if (!chapters.has(key)) {
      chapters.set(key, item);
    }
  }

  return chapters;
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
  const moves = operations.flatMap((operation) =>
    operation.kind === "moveChapters" ? operation.moves : [],
  );

  if (moves.length === 0) {
    return null;
  }

  const [was, now] = [listOpenChapters(before), listOpenChapters(after)];
  const [wasNext] = was.keys();
  const [isNext] = now.keys();

  const isMovedTo = (to: (typeof moves)[number]["to"]) => {
    const skillIds = new Set(moves.flatMap((move) => (move.to === to ? move.skillIds : [])));
    return ({ skillId }: PathRow) => skillIds.has(skillId ?? "");
  };

  const [isAsked, isPutOff] = [isMovedTo("next"), isMovedTo("later")];
  const asked = [...now].filter(([, row]) => isAsked(row));
  const next = asked.length > 0 ? asked : [...now].filter(([key]) => key === isNext);

  const waiting = [...now].filter(
    ([key, row]) => (key === wasNext && key !== isNext) || isPutOff(row),
  );

  const out = [...was].filter(([key]) => !now.has(key));

  const titles = await loadChapterTitles(
    [...next, ...waiting, ...out].flatMap(([, { chapterId }]) => chapterId ?? []),
  );

  const nameOf = ([, { chapterId, title }]: [string, PathRow]) =>
    titles.get(chapterId ?? "") ?? title;

  return {
    next: next.map((row) => nameOf(row)),
    out: out.map((row) => nameOf(row)),
    waiting: waiting.map((row) => nameOf(row)),
  };
}
