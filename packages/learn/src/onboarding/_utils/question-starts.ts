import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type OnboardingAnswer } from "../onboarding-actions";
import { readLevelChoice, toLevelChoice } from "../steps/level-choices";
import { findGivenAnswer } from "./answered-step";
import {
  readExamTargetAnswer,
  readFollowUpAnswers,
  readKnownSubjects,
  readPurpose,
  readReason,
  readRole,
} from "./onboarding-view-reads";

/**
 * What a setup question opens on: the learner's latest answer to it this visit, saved or not, else
 * the answer saved on the goal, so Back and a reload both show what they chose.
 */
type Start = { given: readonly OnboardingAnswer[]; view: PathOnboardingView };

export function startPurpose({ given, view }: Start) {
  return findGivenAnswer(given, "purpose")?.purpose ?? readPurpose(view.goal.details);
}

export function startRole({ given, view }: Start) {
  const role = findGivenAnswer(given, "role");

  if (!role) {
    return readRole(view.goal.details);
  }

  return { role: role.role ?? "", second: role.targetPosition ?? role.tasks ?? "" };
}

export function startReason({ given, view }: Start) {
  const reason = findGivenAnswer(given, "reason");

  if (!reason) {
    return readReason(view.goal.details);
  }

  return { reason: reason.reason, words: reason.words ?? "" };
}

export function startTarget({ given, view }: Start) {
  const target = findGivenAnswer(given, "target");
  return target ? (target.target ?? "") : readExamTargetAnswer(view.goal.details);
}

export function startDate({ given, view }: Start) {
  const date = findGivenAnswer(given, "targetDate");
  return date ? date.targetDate : view.goal.examDate;
}

export function startFollowUps({ given, view }: Start) {
  const followUps = findGivenAnswer(given, "followUps");

  if (!followUps) {
    return readFollowUpAnswers(view.goal.details, view.followUps);
  }

  return view.followUps.map((_, index) => followUps.answers[index] ?? "");
}

export function startLevel({ given, view }: Start) {
  const level = findGivenAnswer(given, "level");
  return level ? toLevelChoice(level) : readLevelChoice(view.goal.details);
}

export function startKnownSubjects({ given, view }: Start) {
  const level = findGivenAnswer(given, "level");
  return level ? (level.knownSubjects ?? []) : readKnownSubjects(view.goal.details);
}
