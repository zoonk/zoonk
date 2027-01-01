import {
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { EMPTY_QUEUE, type FlowState } from "./answered-step";

export const QUESTION_STEPS = [
  "contentCountry",
  "reason",
  "target",
  "targetDate",
  "examChoice",
  "level",
] as const;

const STEP_SCREENS = new Set<string>([...QUESTION_STEPS, "buddy", "placement"]);

function isStepScreen(step: unknown): step is OnboardingStep {
  return typeof step === "string" && STEP_SCREENS.has(step);
}

function getAnsweredScreens(view: OnboardingView): OnboardingStep[] {
  const answered = view.goal.details.answered;
  return Array.isArray(answered) ? answered.filter((step) => isStepScreen(step)) : [];
}

export function openSteps(view: OnboardingView): FlowState {
  return {
    current: view.steps[0] ?? "plan",
    history: getAnsweredScreens(view),
    queue: EMPTY_QUEUE,
    view,
  };
}

function opensOnPlan({ steps }: Pick<OnboardingView, "steps">): boolean {
  return (steps[0] ?? "plan") === "plan";
}

/**
 * The page is read again after See plan, and when the router returns to screens it kept. What's shown
 * stays, unless the questions ended or came back in a way these screens haven't heard of.
 */
export function readStepsAgain({
  lastRead,
  state,
  view,
}: {
  lastRead: OnboardingView;
  state: FlowState;
  view: OnboardingView;
}): FlowState {
  const onPlan = opensOnPlan(view);

  if (onPlan === opensOnPlan(lastRead) || onPlan === opensOnPlan(state.view)) {
    return state;
  }

  return { ...openSteps(view), queue: { ...EMPTY_QUEUE, nextId: state.queue.nextId } };
}
