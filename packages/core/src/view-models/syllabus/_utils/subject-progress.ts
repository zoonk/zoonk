import { countLessonProgress } from "../../../plans/_utils/work-progress";
import { type SyllabusItem } from "./syllabus-input";

/** A tested-out item may represent multiple skills but must still count as one lesson. */
export function uniquePlanItems(items: readonly SyllabusItem[]): SyllabusItem[] {
  return [
    ...new Map(items.filter((item) => !item.coverageOnly).map((item) => [item.id, item])).values(),
  ];
}

export function getSubjectProgress(items: readonly SyllabusItem[]) {
  const { known, studied, total } = countLessonProgress(uniquePlanItems(items));
  return { lessonsDone: studied, lessonsKnown: known, lessonsTotal: total };
}
