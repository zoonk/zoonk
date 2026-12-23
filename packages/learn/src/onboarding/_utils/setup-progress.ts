import { guideQuestionGroup } from "@zoonk/core/view-models/onboarding/guide-questions";
import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";

type ProgressInput = {
  current: PathOnboardingStep;
  history: readonly PathOnboardingStep[];
  queue: { given: readonly { question: string }[] };
  view: { goal?: { kind: string }; steps: readonly PathOnboardingStep[] };
};

/**
 * The questions of `current`'s own count, a dash each: as many as the goal's card or About you's
 * intro said, so one settled before this visit has none. A language's level test opens on its
 * offer, which that card counts too. An answer can add a question, whose dash joins those ahead.
 * None for a single question.
 */
export function getSetupProgress({
  current,
  history,
  queue: { given },
  view,
}: ProgressInput): { current: number; total: number } | null {
  const groupOf = (step: PathOnboardingStep) =>
    step === "placement" && view.goal?.kind === "language" ? "goal" : guideQuestionGroup(step);

  const group = groupOf(current);

  if (!group) {
    return null;
  }

  // Each question counts once, where the learner meets it: an earlier one opened again from a later
  // screen keeps its place, and the screen it was opened from is still ahead.
  const ahead = view.steps.filter((step) => groupOf(step) === group);

  const behind = history.filter(
    (step) =>
      groupOf(step) === group &&
      (step === current || !ahead.includes(step)) &&
      given.some(({ question }) => question === step),
  );

  const order = [...new Set([...behind, current, ...ahead])];
  return order.length > 1 ? { current: order.indexOf(current), total: order.length } : null;
}
