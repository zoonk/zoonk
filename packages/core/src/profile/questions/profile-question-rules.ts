import { type Goal } from "@zoonk/db";
import { type ProfileQuestion } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";

export const PROFILE_QUESTIONS = [
  "addressForm",
  "work",
  "studies",
  "watch",
  "listen",
  "play",
  "read",
  "activities",
  "tools",
  "conditions",
  "learningSupport",
] as const satisfies readonly ProfileQuestion[];
/** App languages whose "you" can mark gender: only their onboarding asks how to address the learner. */
const ADDRESS_FORM_LANGUAGES = new Set(["de", "es", "fr", "it", "pl", "pt"]);

/** @public */
export const BIOGRAPHY_QUESTIONS = [
  "work",
  "tools",
  "studies",
  "watch",
  "listen",
  "play",
  "read",
  "activities",
] as const;
export const PROFILE_QUESTION_VERSIONS: Record<ProfileQuestion, number> = {
  activities: 1,
  addressForm: 1,
  conditions: 1,
  learningSupport: 1,
  listen: 1,
  play: 1,
  read: 1,
  studies: 1,
  tools: 1,
  watch: 1,
  work: 1,
};

export const MAX_PROFILE_FAVORITES_LENGTH = 120;
export const MAX_PROFILE_TOOL_PICKS = 100;
export const MAX_PROFILE_JOB_LENGTH = 80;
export const MAX_PROFILE_SUBJECT_LENGTH = 80;
export const MAX_CONDITION_NOTE_LENGTH = 120;

export function isProfileQuestion(question: string): question is ProfileQuestion {
  return PROFILE_QUESTIONS.some((id) => id === question);
}
export function isBiographyQuestion(question: ProfileQuestion): boolean {
  return BIOGRAPHY_QUESTIONS.some((id) => id === question);
}

type ProfileQuestionsInput = {
  answered: Partial<Record<ProfileQuestion, number>>;
  goal: Pick<Goal, "kind" | "details" | "language" | "replacesGoalId">;
  memoryEnabled: boolean;
};

/**
 * What About you still asks for a goal, in order. A language's lessons have no example about the
 * learner to fill, so a language goal asks nothing.
 */
export function getUnansweredProfileQuestions({
  goal,
  answered,
  memoryEnabled,
}: ProfileQuestionsInput): ProfileQuestion[] {
  if (goal.kind === "explain" || goal.kind === "language" || goal.replacesGoalId) {
    return [];
  }

  const skipped =
    isJsonObject(goal.details) && Array.isArray(goal.details.answered) ? goal.details.answered : [];

  return PROFILE_QUESTIONS.filter(
    (question) =>
      (answered[question] ?? 0) < PROFILE_QUESTION_VERSIONS[question] &&
      !skipped.includes(question) &&
      (memoryEnabled || !isBiographyQuestion(question)) &&
      (question !== "addressForm" || ADDRESS_FORM_LANGUAGES.has(goal.language)),
  );
}

/** Setup's About you, which ends once the learner pressed the plan reveal's action. */
export function getProfileSteps({
  goal,
  ...input
}: ProfileQuestionsInput & { goal: Pick<Goal, "planRevealedAt"> }): ProfileQuestion[] {
  return goal.planRevealedAt ? [] : getUnansweredProfileQuestions({ ...input, goal });
}
