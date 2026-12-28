import "server-only";
import { type Goal } from "@zoonk/db";
import { getLanguageLevelTest } from "../../../language/level-test/get-language-level-test";
import {
  type LanguageLevelTestView,
  getQuickTestMinutes,
} from "../../../language/level-test/level-test-contract";
import { loadPlacementPlan } from "../../../learner/_utils/goal-skill-graph";
import { readCoursePlacementOffer } from "../../../learner/placement/_utils/course-placement-offer";
import {
  type PlacementState,
  loadPlacementState,
  loadPlacementWithSummary,
  readPlacementDay,
} from "../../../learner/placement/_utils/load-placement-state";
import { readPlacementAttempt } from "../../../learner/placement/_utils/placement-attempt-record";
import { readFocusTestRecord } from "../../../learner/placement/focus-test-state";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingStep,
  type OnboardingView,
} from "../onboarding-contract";

type PlacementStep = NonNullable<OnboardingView["placement"]>;
type OfferMode = "direct" | "offer";

type PlacementRead = {
  placement: PlacementStep;
  state?: PlacementState;
  language?: LanguageLevelTestView;
};

async function readLanguage({
  goal,
  mode,
}: {
  goal: Goal;
  mode: OfferMode;
}): Promise<PlacementRead | null> {
  const read = await getLanguageLevelTest(goal.id);
  const test = { kind: "language" as const };

  if (read.status !== "ready") {
    return null;
  }

  if ("attemptId" in read.test && read.test.attemptId) {
    return {
      language: read.test,
      placement: {
        mode: "resume",
        resultReady: read.test.result?.attemptId === read.test.attemptId,
        test,
      },
    };
  }

  if (mode === "direct" || read.test.status === "preparing" || read.test.next.kind === "question") {
    return { language: read.test, placement: { mode, test } };
  }

  return null;
}

async function readFocus({
  goal,
  mode,
}: {
  goal: Goal;
  mode: OfferMode;
}): Promise<PlacementRead | null> {
  const record = readFocusTestRecord(goal);
  const [plan, today] = await Promise.all([loadPlacementPlan(goal.id), readPlacementDay(goal)]);

  const { state } = await loadPlacementWithSummary({
    goalId: goal.id,
    plan,
    today,
    userId: goal.userId,
  });

  const quick = state.focusTest?.offers.find((offered) => offered.length === "quick");
  const offer = quick ? { minutes: quick.minutes, questions: quick.questions } : null;
  const test = { kind: "focus" as const, offer };

  if (record?.sitting || state.focusTest?.checkpoint) {
    return {
      placement: {
        mode: "resume",
        resultReady: !record?.sitting && Boolean(state.focusTest?.checkpoint),
        test,
      },
      state,
    };
  }

  return mode === "direct" || offer ? { placement: { mode, test }, state } : null;
}

async function readCourse({
  goal,
  mode,
}: {
  goal: Goal;
  mode: OfferMode;
}): Promise<PlacementRead | null> {
  const { attempt, result } = readPlacementAttempt(goal);

  if (attempt || result) {
    return {
      placement: {
        mode: "resume",
        resultReady: !attempt && Boolean(result),
        test: { kind: "course", offer: null },
      },
    };
  }

  const offer = await readCoursePlacementOffer(goal);

  return mode === "direct" || offer
    ? { placement: { mode, test: { kind: "course", offer } } }
    : null;
}

const SUBJECT_QUESTIONS = new Set<OnboardingStep>(ONBOARDING_QUESTIONS);

function hasSubjectQuestions(steps: OnboardingStep[]): boolean {
  return steps.some((step) => SUBJECT_QUESTIONS.has(step));
}

/** A test is offered as soon as it can be made: one whose questions are still being written waits for them once opened. */
function readPlacementOffer(goal: Goal, mode: OfferMode): Promise<PlacementRead | null> {
  if (goal.kind === "language") {
    return readLanguage({ goal, mode });
  }

  if (goal.kind === "exam") {
    return readFocus({ goal, mode });
  }

  return goal.kind === "learn" ? readCourse({ goal, mode }) : Promise.resolve(null);
}

export async function readOnboardingPlacement({
  goal,
  includeCurrentTest,
  requested,
  steps,
}: {
  goal: Goal;
  includeCurrentTest: boolean;
  requested: boolean;
  steps: OnboardingStep[];
}): Promise<PlacementRead | null> {
  const index = steps.indexOf("placement");

  if (index === -1 || hasSubjectQuestions(steps.slice(0, index))) {
    return null;
  }

  const outcome = await readPlacementOffer(goal, requested ? "direct" : "offer");

  if (!outcome) {
    return null;
  }

  const { placement } = outcome;

  if (
    includeCurrentTest &&
    index === 0 &&
    placement.test.kind === "course" &&
    placement.mode === "resume"
  ) {
    const state = await loadPlacementState({ goalId: goal.id, userId: goal.userId });
    return { placement, state };
  }

  return outcome;
}

export function readQuickTestMinutes({
  kind,
  placement,
}: {
  kind: Goal["kind"];
  placement: OnboardingView["placement"];
}): number {
  const test = placement?.test;

  if (test?.kind === "course" && test.offer) {
    return test.offer.estimatedMinutes;
  }

  if (test?.kind === "focus" && test.offer) {
    return test.offer.minutes;
  }

  return getQuickTestMinutes(kind);
}
