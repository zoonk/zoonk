"use client";

import { getPathname, useRouter } from "@/i18n/navigation";
import { getGoalOpensHref, getTailorHref } from "@/lib/goals/goal-opens-href";
import { GOAL_PARAM, PLAN_PARAM } from "@/lib/public/public-hrefs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type OnboardingNavigation } from "@zoonk/learn/onboarding/onboarding-actions";
import { DRAFT_PARAM, START_AGAIN_PARAM } from "./start-params";

/** Without a navigation: the screen already shows the draft, and a refresh reads it back. */
function replaceDraftParam(draftId: string | null) {
  const url = new URL(globalThis.location.href);

  url.searchParams.delete("review");
  url.searchParams.delete(GOAL_PARAM);
  url.searchParams.delete(START_AGAIN_PARAM);

  if (draftId) {
    url.searchParams.set(DRAFT_PARAM, draftId);
  } else {
    url.searchParams.delete(DRAFT_PARAM);
  }

  globalThis.history.replaceState(null, "", url);
}

export function useOnboardingNavigation(): OnboardingNavigation {
  const router = useRouter();
  const locale = useAppLocale();

  // The goal whose steps open is the active one now, while the pages kept from before show the one
  // before it. The refresh waits for the navigation, so it reads the steps page, not the one left.
  const replaceSteps = (goalId: string) => {
    router.replace(`/start/${goalId}`);
    router.refresh();
  };

  return {
    refreshPages: () => router.refresh(),
    replaceSteps,
    showDraft: replaceDraftParam,
    toExplanation: (goalId) => router.push(`/explain/${goalId}`),
    toGoal: (goalId, opens, card) => {
      const href = getGoalOpensHref({ goalId, opens });

      if (!card) {
        router.replace(href);
        router.refresh();
        return;
      }

      const url = new URL(globalThis.location.href);
      url.pathname = getPathname({ href: "/start", locale });
      const plan = url.searchParams.get(PLAN_PARAM);

      url.search = new URLSearchParams({
        [DRAFT_PARAM]: card.draft.id,
        review: card.goalIds.join(","),
      }).toString();

      if (plan) {
        url.searchParams.set(PLAN_PARAM, plan);
      }

      globalThis.history.replaceState(null, "", url);
      router.push(href);
      router.refresh();
    },
    toStart: () => router.push(`/start?${START_AGAIN_PARAM}=${Date.now()}`),
    toTailor: (goalId) => router.push(getTailorHref(goalId)),
    toToday: () => router.push("/today"),
  };
}
