import { isProfileQuestion } from "@zoonk/core/profile/questions/profile-question-rules";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { QUESTIONS_THAT_ADD_QUESTIONS } from "@zoonk/core/view-models/onboarding/questions-that-add-questions";

type ProgressInput = {
  current: PathOnboardingStep;
  history: readonly PathOnboardingStep[];
  view: { steps: readonly PathOnboardingStep[]; followUps?: readonly string[] };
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
}): { current: number; order: Step[] } {
  const passed = behind.filter((step) => step === current || !ahead.includes(step));
  const order = [...new Set([...passed, current, ...ahead])];
  return { current: order.indexOf(current), order };
}

/**
 * No dashes until the count of questions left is known: an answer still to come could add one, and
 * dashes would promise an end that moves. None for a plan that no question led to either.
 */
export function getSetupProgress({
  current,
  followUpIndex = 0,
  history,
  view,
}: ProgressInput & { followUpIndex?: number }): { current: number; total: number } | null {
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

  const followUps = place.order.indexOf("followUps");
  const extra = followUps === -1 ? 0 : Math.max(0, (view.followUps?.length ?? 0) - 1);
  const total = place.order.length + extra;
  const passed = place.current > followUps ? extra : 0;
  const offset = current === "followUps" ? followUpIndex : passed;
  return total > 1 ? { current: place.current + offset, total } : null;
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
  const total = place.order.length;
  return { canSkipAll: position < total, current: position, total };
}
