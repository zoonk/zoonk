import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-contract";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { QUESTIONS_THAT_ADD_QUESTIONS } from "@zoonk/core/view-models/onboarding/questions-that-add-questions";

type ProgressInput = {
  current: PathOnboardingStep;
  history: readonly PathOnboardingStep[];
  view: { steps: readonly PathOnboardingStep[] };
};

/** A test is a task of its own, so it has no dash; the plan the questions lead to is the last one. */
function hasDash(step: PathOnboardingStep): boolean {
  return step !== "placement";
}

/** Every profile screen shares one dot, so the bar keeps its scale. */
function toDot(step: PathOnboardingStep): string {
  return isProfileQuestion(step) ? "profile" : step;
}

/**
 * Each question counts once, where the learner meets it: an earlier one opened again from a later
 * screen keeps its place, and the screen it was opened from is still ahead.
 */
function getPlace<Step extends string>({
  ahead,
  behind,
  current,
}: {
  ahead: readonly Step[];
  behind: readonly Step[];
  current: Step;
}): { current: number; total: number } {
  const passed = behind.filter((step) => step === current || !ahead.includes(step));
  const order = [...new Set([...passed, current, ...ahead])];
  return { current: order.indexOf(current), total: order.length };
}

/**
 * No dashes until the count of questions left is known: an answer still to come could add one, and
 * dashes would promise an end that moves. None for a plan that no question led to either.
 */
export function getSetupProgress({
  current,
  history,
  view,
}: ProgressInput): { current: number; total: number } | null {
  const countKnown = ![current, ...view.steps].some((step) =>
    QUESTIONS_THAT_ADD_QUESTIONS.includes(step),
  );

  if (!hasDash(current) || !countKnown) {
    return null;
  }

  const place = getPlace({
    ahead: view.steps.filter((step) => hasDash(step)).map((step) => toDot(step)),
    behind: history.filter((step) => hasDash(step)).map((step) => toDot(step)),
    current: toDot(current),
  });

  return place.total > 1 ? place : null;
}

/** Counts only this run's profile screens, so a learner with memory off sees "1 of 2". */
export function getProfileProgress({
  current,
  history,
  view,
}: ProgressInput): { canSkipAll: boolean; current: number; total: number } | null {
  if (!isProfileQuestion(current)) {
    return null;
  }

  const place = getPlace({
    ahead: view.steps.filter((step) => isProfileQuestion(step)),
    behind: history.filter((step) => isProfileQuestion(step)),
    current,
  });

  const position = place.current + 1;
  return { canSkipAll: position < place.total, current: position, total: place.total };
}
