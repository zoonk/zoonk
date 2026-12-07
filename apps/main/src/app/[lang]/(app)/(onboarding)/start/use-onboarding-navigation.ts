"use client";

import { useRouter } from "@/i18n/navigation";
import { GOAL_PARAM } from "@/lib/public/public-hrefs";
import { type OnboardingNavigation } from "@zoonk/learn/onboarding/onboarding-actions";
import { DRAFT_PARAM, START_AGAIN_PARAM } from "./start-params";

/** Without a navigation: the screen already shows the draft, and a refresh reads it back. */
function replaceDraftParam(draftId: string | null) {
  const url = new URL(globalThis.location.href);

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

  // The goal whose steps open is the active one now, while the pages kept from before show the one
  // before it. The refresh waits for the navigation, so it reads the steps page, not the one left.
  // The steps take the place of the page that started the goal, so Back leaves setup instead of
  // offering to start another.
  const replaceSteps = (goalId: string) => {
    router.replace(`/start/${goalId}`);
    router.refresh();
  };

  return {
    refreshPages: () => router.refresh(),
    replaceSteps,
    showDraft: replaceDraftParam,
    toExplanation: (goalId) => router.push(`/explain/${goalId}`),
    toLesson: (href) => router.push(href),
    toStart: () => router.push(`/start?${START_AGAIN_PARAM}=${Date.now()}`),
    toSteps: replaceSteps,
    toToday: () => router.push("/today"),
  };
}
