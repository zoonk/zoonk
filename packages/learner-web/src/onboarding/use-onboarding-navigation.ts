"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type ConfirmedCard,
  type OnboardingNavigation,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { GOAL_PARAM } from "@zoonk/utils/typed-words-params";
import { getPathname, useRouter } from "../i18n/navigation";
import { getGoalOpensHref, getTailorHref } from "../lib/goals/goal-opens-href";
import { PLAN_PARAM } from "../lib/goals/goal-start-hrefs";
import { renameEntry } from "./renamed-entries";
import { DRAFT_PARAM, REVIEW_PARAM, START_AGAIN_PARAM } from "./start-params";

/** A refresh reads the draft back, and the goals it made while it's still confirmed. */
function getDraftAddress({
  confirmed,
  draftId,
}: {
  confirmed?: ConfirmedCard | null;
  draftId: string | null;
}) {
  const url = new URL(globalThis.location.href);

  url.searchParams.delete(REVIEW_PARAM);
  url.searchParams.delete(GOAL_PARAM);
  url.searchParams.delete(START_AGAIN_PARAM);

  if (draftId) {
    url.searchParams.set(DRAFT_PARAM, draftId);
  } else {
    url.searchParams.delete(DRAFT_PARAM);
  }

  if (confirmed && confirmed.draft.id === draftId) {
    url.searchParams.set(REVIEW_PARAM, confirmed.goalIds.join(","));
  }

  return url;
}

export function useOnboardingNavigation({
  confirmed,
  page,
}: {
  confirmed?: ConfirmedCard | null;
  page?: React.RefObject<HTMLElement | null>;
} = {}): OnboardingNavigation {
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
    showDraft: (draftId) =>
      renameEntry({ page: page?.current ?? null, url: getDraftAddress({ confirmed, draftId }) }),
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
        [REVIEW_PARAM]: card.goalIds.join(","),
      }).toString();

      if (plan) {
        url.searchParams.set(PLAN_PARAM, plan);
      }

      renameEntry({ page: null, url });
      router.push(href);
      router.refresh();
    },
    toStart: () => router.push(`/start?${START_AGAIN_PARAM}=${Date.now()}`),
    toTailor: (goalId) => router.push(getTailorHref(goalId)),
    toToday: () => router.push("/today"),
  };
}
