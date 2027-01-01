"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type OnboardingAttempt,
  startOnboardingAttempt,
} from "@zoonk/learn/onboarding/entry/attempt-clock";
import { handOffGoal, sendGoal } from "@zoonk/learn/onboarding/entry/understanding-start";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";
import { useRouter } from "../../i18n/navigation";

/** Loaded on the first tap, so the page doesn't ship the account and actions code to visitors who only read. */
async function sendHomeGoal({
  attempt,
  goal,
  language,
  sourceIds,
}: {
  attempt: OnboardingAttempt;
  goal: string;
  language: string;
  sourceIds?: string[];
}): Promise<StartUnderstandingOutcome> {
  const { data: actions } = await safeAsync(
    () => import("../../onboarding/understanding-client-actions"),
  );

  if (!actions) {
    return { status: "failed" };
  }

  return sendGoal({
    attempt,
    goal,
    language,
    material: { sourceIds },
    understanding: actions.WEB_UNDERSTANDING_ACTIONS,
  });
}

/** `/start` opens at once and shows the goal on its way, then what was understood or what went wrong. */
export function useSendGoal() {
  const locale = useAppLocale();
  const router = useRouter();

  return (goal: string, sourceIds?: string[]) => {
    const attempt = startOnboardingAttempt({
      hasAttachment: Boolean(sourceIds?.length),
      track: trackEvent,
    });

    handOffGoal({
      attemptId: attempt.id,
      goal,
      outcome: sendHomeGoal({ attempt, goal, language: locale, sourceIds }),
    });

    router.push("/start");
  };
}
