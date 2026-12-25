import { type LanguageReason, isLanguageReason } from "@zoonk/core/language/aims/language-aims";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getString } from "@zoonk/utils/json";
import { type ExamTarget } from "../steps/question-steps";

export function getNativeLanguage(view: PathOnboardingView): string {
  const native = view.goal.details.nativeLanguage;
  return typeof native === "string" && native.trim() ? native : view.goal.language;
}

const EXAM_TARGETS: readonly ExamTarget[] = ["admission", "position", "score"];

export function getExamTarget(details: Record<string, unknown>): ExamTarget {
  return EXAM_TARGETS.find((target) => target === details.examTarget) ?? "admission";
}

/** The reason picked, with the words typed in its place for a certificate or Something else. */
export function readReason(details: Record<string, unknown>): {
  reason: LanguageReason | null;
  words: string;
} {
  const choice = isLanguageReason(details.reasonChoice) ? details.reasonChoice : null;
  const saved = getString(details, "reason") ?? "";
  return { reason: choice, words: choice && saved !== choice ? saved : "" };
}

const TARGET_FIELDS: Record<ExamTarget, string> = {
  admission: "targetNote",
  position: "targetPosition",
  score: "targetScore",
};

export function readExamTargetAnswer(details: Record<string, unknown>): string {
  return getString(details, TARGET_FIELDS[getExamTarget(details)]) ?? "";
}
