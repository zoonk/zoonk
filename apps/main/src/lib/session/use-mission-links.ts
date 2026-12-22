"use client";

import { switchGoal } from "@/app/[lang]/(app)/(learn)/_components/switch-goal";
import { getGoalFocusTestHref } from "@/lib/focus-test/focus-test-href";
import { getTailorHref } from "@/lib/goals/goal-opens-href";
import {
  restoreOnboardingMissionAction,
  skipOnboardingMissionsAction,
} from "@/lib/onboarding-missions/onboarding-mission-skips";
import {
  getGoalLevelTestHref,
  getGoalPlacementTestHref,
} from "@/lib/placement-test/level-check-href";
import { type StepOpens } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type MissionLinks, type MissionStop } from "@zoonk/learn/missions/mission-links";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { MOCK_ENTRY_HREFS } from "@zoonk/learner-web/lib/mocks/mock-entry-hrefs";
import { openBlockStopAction } from "@zoonk/learner-web/lib/session/study-session-actions";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { useGoToStudyDestination } from "@zoonk/learner-web/lib/session/use-study-navigation";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo } from "react";

/**
 * Opens the stop that holds a block, from a link in a buddy's answer. Resolves like
 * `useGoToStudyDestination`.
 */
export function useOpenMissionBlock() {
  const router = useRouter();
  const go = useGoToStudyDestination();

  return useCallback(
    async (blockId: string): Promise<boolean> => {
      const here = openingHere();

      const opened = await answerHere(
        noteAppWrite(openBlockStopAction({ blockId, timeZone: getLocalTimeZone() })),
        here,
      );

      if (typeof opened === "string") {
        return opened === "left";
      }

      // Only an answer with nothing to open reads the page again: Next turns a refresh that can't
      // reach the server into a full page load, which offline lands on the browser's error page.
      if (!opened.answer) {
        router.refresh();
        return false;
      }

      return go(opened.answer, { here });
    },
    [go, router],
  );
}

/** Where an onboarding step is done: the goal's own page for it, or the app's. */
function getStepTarget({
  opens,
  openStop,
  goalId,
  router,
}: {
  opens: StepOpens;
  openStop: MissionLinks["openStop"];
  goalId: string;
  router: ReturnType<typeof useRouter>;
}) {
  switch (opens.kind) {
    case "setup":
      return getTailorHref(opens.goalId);
    case "aboutYou":
      return "/settings/about-you";
    case "buddy":
      return "/buddy";
    case "newGoal":
      return "/start";
    case "mindMaps":
      return "/mind-maps";
    case "mistakes":
      return "/mistakes";
    case "placement":
      return getGoalPlacementTestHref(opens.goalId);
    case "levelTest":
      return getGoalLevelTestHref(opens.goalId);
    case "pronunciation":
      return `/pronunciation?goal=${opens.goalId}`;
    case "examFocus":
      return getGoalFocusTestHref(opens.goalId);
    case "mockChooser":
    case "chapterTest":
    case "goal":
    case "plan":
    case "upload": {
      const href = opens.kind === "mockChooser" ? MOCK_ENTRY_HREFS.choose : "/plan";

      if (opens.goalId === goalId) {
        return href;
      }

      return async () => {
        const switched = await answerHere(switchGoal(opens.goalId), openingHere());

        if (typeof switched === "string") {
          return switched === "left";
        }

        if (switched.answer) {
          router.push(href);
        }

        return switched.answer;
      };
    }
    case "stop":
      return () => openStop({ goalId: opens.goalId, stopKey: opens.stopKey });
    default:
      return opens satisfies never;
  }
}

export function useMissionLinks({
  goalId,
  openStop,
}: {
  goalId: string;
  openStop: (stop: MissionStop) => Promise<boolean>;
}): MissionLinks {
  const router = useRouter();

  return useMemo(
    () => ({
      hrefs: {
        areaPractice: (areaId) => `/content/chapters/${areaId}`,
        buddy: "/buddy",
        call: (chapterId) => `/content/units/${chapterId}`,
        mistakePractice: "/mistakes/practice",
        mockChooser: MOCK_ENTRY_HREFS.choose,
        pronunciation: `/pronunciation?goal=${goalId}`,
      },
      onboarding: {
        restore: async (key) => {
          const saved = await restoreOnboardingMissionAction(key);

          if (saved) {
            router.refresh();
          }

          return saved;
        },
        skip: async (keys) => {
          const saved = await skipOnboardingMissionsAction(keys);

          if (saved) {
            router.refresh();
          }

          return saved;
        },
        targetOf: (opens) => getStepTarget({ goalId, openStop, opens, router }),
      },
      openStop,
    }),
    [goalId, openStop, router],
  );
}
