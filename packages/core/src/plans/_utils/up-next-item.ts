import { type PlanItem } from "@zoonk/db";
import { LEARN_KINDS, isWritingItem } from "../path/plan-item-rules";

export type UpNextCandidate = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "status"> & {
  id: string | null;
};

export type ActiveLearnBlock = { lessonId: string | null; planItemId: string | null };

function chooseNextItem<Item extends Pick<PlanItem, "kind">>({
  first,
  written,
  writtenIsLater,
}: {
  first: Item | undefined;
  written: Item | undefined;
  writtenIsLater: boolean;
}): Item | undefined {
  return written && (!writtenIsLater || written.kind === "lesson") ? written : first;
}

function findNextItem<Item extends Omit<UpNextCandidate, "id">>(
  items: readonly Item[],
): Item | undefined {
  const todo = items.filter((item) => item.status === "todo");
  const [first] = todo;
  const written = todo.find((item) => !isWritingItem(item));

  return chooseNextItem({ first, written, writtenIsLater: written !== first });
}

function listStartedItems<Item extends UpNextCandidate>({
  items,
  activeBlocks,
}: {
  items: readonly Item[];
  activeBlocks: readonly ActiveLearnBlock[];
}): Item[] {
  const todo = items.filter((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");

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
  const learn = items.filter((item) => LEARN_KINDS.has(item.kind));
  const [started] = listStartedItems({ activeBlocks, items: learn });

  return started ?? findNextItem(learn);
}
