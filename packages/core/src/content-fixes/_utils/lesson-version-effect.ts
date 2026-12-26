import { type StoredChange } from "../contract";

export function changesLearnerLesson(change: StoredChange): boolean {
  if (change.model === "SharedGrade") {
    return false;
  }

  return change.model !== "Lesson" || change.op !== "setPlan" || change.fields.length > 1;
}
