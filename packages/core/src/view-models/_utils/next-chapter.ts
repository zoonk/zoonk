import { type PathItem } from "../../plans/path/path-item";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";

/** The chapter to go on to after this one, past any whose every lesson the learner skipped. */
export function findNextChapterId({
  chapterId,
  chapterIds,
  items,
}: {
  chapterId: string;
  /** The plan's chapters, in its order. */
  chapterIds: readonly string[];
  items: readonly Pick<PathItem, "chapterId" | "kind" | "status">[];
}): string | null {
  const index = chapterIds.indexOf(chapterId);

  if (index === -1) {
    return null;
  }

  const isSkipped = (id: string) => {
    const own = items.filter((item) => item.chapterId === id && LEARN_KINDS.has(item.kind));
    return own.length > 0 && own.every((item) => item.status === "skipped");
  };

  return chapterIds.slice(index + 1).find((id) => !isSkipped(id)) ?? null;
}
