import { type PathItem } from "../../plans/path/path-item";
import { type PathBlock, isOnlyPathLesson } from "../../plans/path/path-stages";
import { type PathFacts } from "./path-facts";

export function getShownBlock({
  block: { closer, lessons },
  facts: { hiddenPractices },
}: {
  block: PathBlock<PathItem>;
  facts: Pick<PathFacts, "hiddenPractices">;
}): PathBlock<PathItem> {
  return {
    closer: closer && !hiddenPractices.has(closer.key) ? closer : null,
    lessons: lessons.filter((item) => item.status !== "skipped"),
  };
}

export function canSkipLesson({
  item,
  items,
}: {
  item: PathItem;
  items: readonly PathItem[];
}): boolean {
  return (
    (item.status === "todo" || item.status === "skipped") &&
    item.lessonId !== null &&
    !isOnlyPathLesson({ item, items })
  );
}

export function canSkipCloser({ status }: Pick<PathItem, "status">): boolean {
  return status === "todo";
}
