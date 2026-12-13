import { type LanguageReason, isLanguageReason } from "@zoonk/core/language/aims/language-aims";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import {
  ONBOARDING_PURPOSES,
  type OnboardingPurpose,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { isJsonObject } from "@zoonk/utils/json";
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

export function readPurpose(details: Record<string, unknown>): OnboardingPurpose | null {
  return ONBOARDING_PURPOSES.find((purpose) => purpose === details.purpose) ?? null;
}

/** `second` is the role a career change aims for, or what the learner uses it for at work. */
export function readRole(details: Record<string, unknown>): { role: string; second: string } {
  const second = details.purpose === "careerChange" ? "targetPosition" : "tasks";
  return { role: readText(details, "role"), second: readText(details, second) };
}

/** Words saved in place of a reason came with Something else, or a certificate core couldn't name. */
export function readReason(details: Record<string, unknown>): {
  reason: LanguageReason | null;
  words: string;
} {
  const saved = readText(details, "reason");

  if (!saved) {
    return { reason: null, words: "" };
  }

  return isLanguageReason(saved) ? { reason: saved, words: "" } : { reason: "other", words: saved };
}

const TARGET_FIELDS: Record<ExamTarget, string> = {
  admission: "targetNote",
  position: "targetPosition",
  score: "targetScore",
};

export function readExamTargetAnswer(details: Record<string, unknown>): string {
  return readText(details, TARGET_FIELDS[getExamTarget(details)]);
}

export function readFollowUpAnswers(
  details: Record<string, unknown>,
  questions: string[],
): string[] {
  const saved: unknown[] = Array.isArray(details.followUps) ? details.followUps : [];

  return questions.map((question) => {
    const answer = saved.find((entry) => isJsonObject(entry) && entry.question === question);
    return isJsonObject(answer) && typeof answer.answer === "string" ? answer.answer : "";
  });
}
