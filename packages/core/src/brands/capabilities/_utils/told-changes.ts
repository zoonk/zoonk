import { type StoredChange } from "../../../content-fixes/contract";
import { type ReviewItem } from "../../changes/get-brand-change-review";

type StoredScreens = Extract<StoredChange, { op: "setScreens" }>;

/** An AI just wrote these screens, so sending them back would only cost its company tokens. */
function tellScreens({ after, newItems }: StoredScreens) {
  return { newQuestions: newItems.length, screens: after.screens.length };
}

function tellLesson<Row extends { written?: StoredScreens }>({ written, ...lesson }: Row) {
  return { ...lesson, ...(written && { written: tellScreens(written) }) };
}

/** What a change would do, as short as a tool needs it. */
export function tellChange(change: StoredChange): unknown {
  if (change.op === "setScreens") {
    const { after, id, model, op } = change;
    const { screens } = after;

    return { id, model, op, ...tellScreens(change), kinds: screens.map((screen) => screen.kind) };
  }

  if (change.op === "retire") {
    const { taken: _taken, ...told } = change;
    return told;
  }

  if (change.op !== "create") {
    return change;
  }

  if (change.model === "Course") {
    const chapters = change.row.chapters.map((chapter) => ({
      ...chapter,
      lessons: chapter.lessons.map((lesson) => tellLesson(lesson)),
    }));

    return { ...change, row: { ...change.row, chapters } };
  }

  if (change.model === "Chapter") {
    return {
      ...change,
      row: { ...change.row, lessons: change.row.lessons.map((lesson) => tellLesson(lesson)) },
    };
  }

  return change.model === "Lesson" ? { ...change, row: tellLesson(change.row) } : change;
}

/** What the approver reads, without every screen of the lessons that are new. */
export function tellReview(items: readonly ReviewItem[]): unknown[] {
  const isNew = items.some((item) => item.kind === "presence" && item.change === "created");

  return items.flatMap((item): unknown[] => {
    if (item.kind === "outline") {
      return [{ ...item, lessons: item.lessons.map(({ items: _items, ...lesson }) => lesson) }];
    }

    if (item.kind === "look") {
      const { after, before, kind } = item;
      return [{ after, before, kind }];
    }

    return isNew && (item.kind === "screen" || item.kind === "lesson") ? [] : [item];
  });
}
