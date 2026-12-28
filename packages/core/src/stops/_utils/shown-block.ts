import { type PathItem } from "../../plans/path/path-item";
import { type PathBlock, isOnlyPathLesson } from "../../plans/path/path-stages";

export function getShownBlock({ closer, lessons }: PathBlock<PathItem>): PathBlock<PathItem> {
  return { closer, lessons: lessons.filter((item) => item.status !== "skipped") };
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
