import { type PlanItem } from "@zoonk/db";
import { LEARN_KINDS, isWritingItem } from "../path/plan-item-rules";

export type UpNextCandidate = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status"> & {
  id: string | null;
};

export type ActiveLearnBlock = { lessonId: string | null; planItemId: string | null };

function listStartedItems<Item extends UpNextCandidate>({
  todo,
  activeBlocks,
}: {
  todo: readonly Item[];
  activeBlocks: readonly ActiveLearnBlock[];
}): Item[] {
  return activeBlocks.flatMap((block) => {
    const item =
      todo.find((candidate) => block.planItemId !== null && candidate.id === block.planItemId) ??
      todo.find((candidate) => block.lessonId !== null && candidate.lessonId === block.lessonId);

    return item ? [item] : [];
  });
}

export function findUpNextItem<Item extends UpNextCandidate>({
  items,
  activeBlocks,
}: {
  items: readonly Item[];
  activeBlocks: readonly ActiveLearnBlock[];
}): Item | undefined {
  const todo = items.filter((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");
  const [started] = listStartedItems({ activeBlocks, todo });
  const written = todo.find((item) => !isWritingItem(item));

  return started ?? (written?.kind === "lesson" ? written : todo[0]);
}
