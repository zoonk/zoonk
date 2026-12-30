import { type PathItem, isCloser } from "../../../plans/path/path-item";
import { type ChapterView } from "../chapter-contract";

type PathRow = Pick<PathItem, "chapterId" | "kind" | "lessonId" | "status">;

type ChapterCloser = ChapterView["closers"][number];

/** The chapter's lessons in the plan's order; the ones the plan leaves out keep their place after. */
export function orderByPlan<Lesson extends { id: string }>({
  chapterId,
  items,
  lessons,
}: {
  chapterId: string;
  items: readonly PathRow[];
  lessons: readonly Lesson[];
}): Lesson[] {
  const planned = items.flatMap((item) =>
    item.kind === "lesson" && item.chapterId === chapterId && item.lessonId ? [item.lessonId] : [],
  );

  const place = new Map(planned.map((lessonId, index) => [lessonId, index]));
  const rank = (lesson: Lesson) => place.get(lesson.id) ?? planned.length;

  return lessons.toSorted((one, other) => rank(one) - rank(other));
}

const CLOSER_STATES: Record<PathRow["status"], ChapterCloser["state"]> = {
  done: "done",
  skipped: "skipped",
  testedOut: "done",
  todo: "todo",
};

function toCloser({ item, lessonId }: { item: PathRow; lessonId: string }): ChapterCloser {
  return {
    afterLessonId: lessonId,
    kind: item.kind === "boss" ? "trickster" : "practice",
    state: CLOSER_STATES[item.status],
  };
}

/**
 * What closes each of the chapter's blocks on the plan's path, after its last lesson not skipped, so
 * the page lists what Learn serves. A closer a test made needless isn't listed, nor is a unit's call,
 * which its own page holds.
 */
export function listChapterClosers({
  chapterId,
  items,
}: {
  chapterId: string;
  items: readonly PathRow[];
}): ChapterCloser[] {
  const found = items.reduce<{ closers: ChapterCloser[]; last: PathRow | null }>(
    ({ closers, last }, item) => {
      if (!isCloser(item)) {
        return { closers, last: item.kind === "lesson" && item.status !== "skipped" ? item : last };
      }

      const lessonId = last?.chapterId === chapterId ? last.lessonId : null;
      const listed = lessonId && item.kind !== "checkpoint" && item.status !== "testedOut";

      return { closers: listed ? [...closers, toCloser({ item, lessonId })] : closers, last: null };
    },
    { closers: [], last: null },
  );

  return found.closers;
}
