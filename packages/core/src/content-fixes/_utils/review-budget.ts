import { type PreparedFix } from "./prepare-content-fix";

const MAX_REVIEW_UNITS = 10;

/** Lessons sent whole are read one at a time, so each has room of its own for its pictures. */
function countWrittenLessons(change: PreparedFix["changes"][number]): number {
  if (change.op !== "create") {
    return 0;
  }

  if (change.model === "Lesson") {
    return change.row.written ? 1 : 0;
  }

  if (change.model !== "Course" && change.model !== "Chapter") {
    return 0;
  }

  const lessons =
    change.model === "Course"
      ? change.row.chapters.flatMap((chapter) => chapter.lessons)
      : change.row.lessons;

  return lessons.filter((lesson) => lesson.written).length;
}

export function reviewBudgetProblem(fix: PreparedFix): string | null {
  const units = fix.changes.reduce((total, change) => {
    if (change.model === "LessonWord" || change.model === "LessonSentence") {
      return total;
    }

    if (change.op !== "setScreens") {
      return total + 1;
    }

    const words = change.proposal?.words?.filter((entry) => "key" in entry).length ?? 0;
    const sentences = change.proposal?.sentences?.filter((entry) => "key" in entry).length ?? 0;
    return total + 1 + words + sentences;
  }, fix.media.length);

  const lessons = fix.changes.reduce((total, change) => total + countWrittenLessons(change), 0);

  return units > MAX_REVIEW_UNITS * Math.max(1, lessons)
    ? `A fix holds up to ${MAX_REVIEW_UNITS} review units. Each change, word or sentence declaration, and newly generated clip, picture or idea icon counts one. Dependent lesson rows for a shared word or sentence count nothing. Split the changes into smaller fixes.`
    : null;
}
