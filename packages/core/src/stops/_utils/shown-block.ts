import { type PathItem } from "../../plans/path/path-item";
import { isOnlyPathLesson } from "../../plans/path/path-stages";
import { type Stage } from "../../plans/path/stages";

/** What Today shows at once: a stage's lessons, without the skipped ones, and what closes them. */
export function getShownBlock({
  closer,
  lessons,
  practice,
}: Pick<Stage<PathItem>, "closer" | "lessons" | "practice">) {
  return {
    closers: [practice, closer].filter((item) => item !== null),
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
