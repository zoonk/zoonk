import { type LanguageReason, isLanguageReason } from "@zoonk/core/language/aims/language-aims";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type ExamTarget } from "../steps/question-steps";

export function getNativeLanguage(view: PathOnboardingView): string {
  const native = view.goal.details.nativeLanguage;
  return typeof native === "string" && native.trim() ? native : view.goal.language;
}

export function readKnownSubjects(details: Record<string, unknown>): string[] {
  const known = details.knownSubjects;
  return Array.isArray(known) ? known.filter((name) => typeof name === "string") : [];
}

const EXAM_TARGETS: readonly ExamTarget[] = ["admission", "position", "score"];

export function getExamTarget(details: Record<string, unknown>): ExamTarget {
  return EXAM_TARGETS.find((target) => target === details.examTarget) ?? "admission";
}

function readText(details: Record<string, unknown>, key: string): string {
  const value = details[key];
  return typeof value === "string" ? value : "";
}

/** The reason picked, with the words typed in its place for a certificate or Something else. */
export function readReason(details: Record<string, unknown>): {
  reason: LanguageReason | null;
  words: string;
} {
  const choice = isLanguageReason(details.reasonChoice) ? details.reasonChoice : null;
  const saved = readText(details, "reason");
  return { reason: choice, words: choice && saved !== choice ? saved : "" };
}

const TARGET_FIELDS: Record<ExamTarget, string> = {
  admission: "targetNote",
  position: "targetPosition",
  score: "targetScore",
};

export function readExamTargetAnswer(details: Record<string, unknown>): string {
  return readText(details, TARGET_FIELDS[getExamTarget(details)]);
}
