import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  ensureGoalExamWordsById,
  ensureStoredExamWords,
  listExamWordLanguages,
  listOwedExamWords,
} from "@zoonk/core/library/exams/words/ensure-exam-words";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { oweStoredExamPlacements } from "@zoonk/core/library/exams/words/owe-stored-exam-placements";
import { type ResearchAnalytics } from "../_utils/research-analytics";

export async function ensureExamWords({
  wait,
  ...input
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  incoming?: ExamText;
  language: string;
  wait: CallWait;
}) {
  "use step";
  return ensureStoredExamWords({ ...input, serviceTier: chooseServiceTier({ wait }) });
}

export async function listExamWordLanguagesStep(examBlueprintId: string): Promise<string[]> {
  "use step";

  return listExamWordLanguages(examBlueprintId);
}

export async function ensureGoalExamWordsStep(goalId: string, userId?: string) {
  "use step";
  return ensureGoalExamWordsById(goalId, userId);
}

export async function listOwedExamWordsStep(after: string | null) {
  "use step";
  return listOwedExamWords(after);
}

export async function oweStoredExamPlacementsStep(after: string | null) {
  "use step";
  return oweStoredExamPlacements(after);
}
