"use client";

import { useRouter } from "@/i18n/navigation";
import { getGoalFocusTestHref } from "@/lib/focus-test/focus-test-href";
import { getTailorHref } from "@/lib/goals/goal-opens-href";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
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
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo } from "react";
import { openBlockStopAction } from "./study-session-actions";
import { answerHere, openingHere } from "./tap-answer";
import { useGoToStudyDestination } from "./use-study-navigation";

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
function getStepHref(opens: StepOpens): string {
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
      return "/mock/new";
    case "chapterTest":
    case "goal":
    case "plan":
    case "upload":
    case "stop":
      return "/plan";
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
        mockChooser: "/mock/new",
        pronunciation: `/pronunciation?goal=${goalId}`,
      },
      onboarding: {
        hrefOf: getStepHref,
        openStop,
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
      },
      openStop,
    }),
    [goalId, openStop, router],
  );
}
