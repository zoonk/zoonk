import {
  type ConfirmedCard,
  type CreateGoalsOutcome,
  type OnboardingActions,
  type OnboardingRoutes,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { switchLanguage } from "@zoonk/learner-web/i18n/switch-language";
import { getGoalFocusTestHref } from "@zoonk/learner-web/lib/focus-test/focus-test-href";
import { answerOnboarding } from "@zoonk/learner-web/lib/goals/answer-onboarding";
import { askMaterialQuestion } from "@zoonk/learner-web/lib/goals/goal-material-questions";
import { REVEAL_PARAM } from "@zoonk/learner-web/lib/goals/goal-opens-href";
import {
  attachGoalFile,
  attachGoalLink,
  attachGoalText,
  readUploadStatus,
} from "@zoonk/learner-web/lib/goals/goal-uploads";
import { saveOnboardingBuddy } from "@zoonk/learner-web/lib/goals/save-onboarding-buddy";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { readLearnerSummaryAgain } from "@zoonk/learner-web/lib/learner/learner-store";
import { getGoalLessonHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { readFirstLessonAction } from "@zoonk/learner-web/onboarding/first-lesson-action";
import {
  createOnboardingGoalsAction,
  finishPlacementAction,
  getPlanAction,
  joinWaitlistAction,
  releaseSetupAction,
  startOverAction,
} from "@zoonk/learner-web/onboarding/onboarding-actions";
import { WEB_UNDERSTANDING_ACTIONS } from "@zoonk/learner-web/onboarding/understanding-client-actions";
import { isValidLocale } from "@zoonk/utils/locale";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo, useRef, useState } from "react";
import { getFocusTestActions } from "./focus-test-client-actions";
import { getLanguagePlanTestActions } from "./language-plan-test-client-actions";
import { getPlacementTestActions } from "./placement-test-client-actions";
import { createGoalsFromPlanLinkAction } from "./plan-link-actions";
import { markPlanRevealedAction } from "./plan-reveal-action";

async function createAsGuest(
  create: () => Promise<CreateGoalsOutcome>,
): Promise<CreateGoalsOutcome> {
  const guest = await ensureGuestSession();

  if (guest.status === "ready") {
    return create();
  }

  return { status: "failed" };
}

/**
 * See plan counts the plan seen as the reveal opens in place. The address says so first, so the
 * goal's page read again after the save keeps the reveal instead of sending a seen plan to Today.
 */
function keepRevealOpen(goalId: string) {
  const url = new URL(globalThis.location.href);

  if (url.pathname.endsWith(`/start/${goalId}`)) {
    url.searchParams.set(REVEAL_PARAM, "true");
    // Without a state of Next.js's own, its router takes the new address for what it reads next.
    globalThis.history.replaceState(null, "", url);
  }
}

/**
 * A visitor becomes a guest before their goal is read, so what follows is theirs and moves to their
 * account. Material goes through the uploads API from the browser: files go straight to storage.
 */
export const WEB_ONBOARDING_ACTIONS: OnboardingActions = {
  answer: async ({ goalId, input, tailor }) => {
    const outcome = await answerOnboarding({ goalId, input, tailor });

    // The frame and the plan's reveal draw the buddy just picked, not the one read before.
    if (input.question === "buddy" && outcome.status === "saved") {
      readLearnerSummaryAgain();
    }

    return outcome;
  },
  askMaterial: askMaterialQuestion,
  attach: {
    file: attachGoalFile,
    link: attachGoalLink,
    readStatus: readUploadStatus,
    text: attachGoalText,
  },
  createGoals: (input) => createAsGuest(() => createOnboardingGoalsAction(input)),
  finishPlacement: async (input) =>
    (await finishPlacementAction({ ...input, timeZone: getLocalTimeZone() })) !== null,
  focusTest: getFocusTestActions,
  getPlan: getPlanAction,
  joinWaitlist: joinWaitlistAction,
  languagePlanTest: getLanguagePlanTestActions,
  markPlanRevealed: (goalId) => {
    keepRevealOpen(goalId);
    return markPlanRevealedAction(goalId);
  },
  placementTest: getPlacementTestActions,
  readFirstLesson: readFirstLessonAction,
  saveBuddy: async (buddy) => {
    const saved = await saveOnboardingBuddy(buddy);

    // The frame and the next screens draw the buddy just picked, not the one read before.
    if (saved) {
      readLearnerSummaryAgain();
    }

    return saved;
  },
  startOver: startOverAction,
  switchAppLanguage: ({ goalId, language }) => {
    if (isValidLocale(language)) {
      void switchLanguage({ href: `/start/${goalId}`, locale: language });
    }
  },
  understanding: WEB_UNDERSTANDING_ACTIONS,
};

const WEB_ONBOARDING_ROUTES = {
  focusTest: getGoalFocusTestHref,
  lesson: ({ goalId, lessonId }) => getGoalLessonHref({ lessonId, place: { goalId } }),
  today: "/today",
} satisfies Omit<OnboardingRoutes, "signUp">;

export function useWebOnboardingRoutes(): OnboardingRoutes {
  const signUp = useSignUpHref();
  return useMemo(() => ({ ...WEB_ONBOARDING_ROUTES, signUp }), [signUp]);
}

function getPlanLinkOnboardingActions(planId: string): OnboardingActions {
  return {
    ...WEB_ONBOARDING_ACTIONS,
    createGoals: (input) => createAsGuest(() => createGoalsFromPlanLinkAction(planId, input)),
  };
}

export function useStartActions({
  confirmation,
  planId,
}: {
  confirmation: ConfirmedCard | null;
  planId: string | null;
}) {
  const [confirmed, setConfirmed] = useState(confirmation);
  const uncertain = useRef<typeof confirmation>(null);

  const actions = planId ? getPlanLinkOnboardingActions(planId) : WEB_ONBOARDING_ACTIONS;
  const goalId = confirmed?.goalIds[0];

  if (!confirmed || !goalId) {
    return { actions, confirmed };
  }

  const release = async () => {
    const result = await releaseSetupAction({
      draftId: confirmed.draft.id,
      goalIds: confirmed.goalIds,
    });

    if (result.status === "allowed") {
      setConfirmed(null);
    }

    return result;
  };

  const reviewed: OnboardingActions = {
    ...actions,
    createGoals: (input) =>
      uncertain.current === confirmed
        ? actions.createGoals(input)
        : Promise.resolve({
            firstLesson: confirmed.draft.opening && {
              id: confirmed.draft.opening.lessonId,
              minutes: confirmed.draft.opening.minutes,
              status: "ready",
              title: confirmed.draft.opening.title,
            },
            goalId,
            goalIds: confirmed.goalIds,
            status: "created",
          }),
    understanding: {
      ...actions.understanding,
      revise: async (input) => {
        const result = await release();

        if (result.status === "limitReached") {
          return result;
        }

        return result.status === "allowed" ? actions.understanding.revise(input) : null;
      },
      start: async (input) => {
        const { draft } = confirmed;
        const ids = input.sourceIds ?? [];

        if (
          input.goal.trim() === draft.prompt.trim() &&
          (!input.materialIntent || input.materialIntent === draft.materialIntent) &&
          ids.length === draft.sources.length &&
          draft.sources.every((source, index) => source.id === ids[index])
        ) {
          return { draft, status: "started" };
        }

        // A lost reply can mean these goals were archived. Reconfirm through the server in that case.
        const previous = uncertain.current;
        uncertain.current = confirmed;

        const result = await actions.understanding.start({
          ...input,
          replacing: { draftId: draft.id, goalIds: confirmed.goalIds },
        });

        if ("draft" in result) {
          setConfirmed(null);
        } else if (result.status !== "failed") {
          uncertain.current = previous;
        }

        return result;
      },
    },
  };

  return { actions: reviewed, confirmed };
}
