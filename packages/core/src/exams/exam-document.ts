import { type Goal } from "@zoonk/db";

export const EXAM_DOCUMENTS = ["guide", "notice"] as const;

export type ExamDocument = (typeof EXAM_DOCUMENTS)[number];

export function getExamDocument(
  goal: Pick<Goal, "kind"> & { targetLanguage?: string | null },
): ExamDocument {
  return goal.kind === "exam" && goal.targetLanguage ? "guide" : "notice";
}
