"use client";

import { useRouter } from "@/i18n/navigation";
import { trackEvent } from "@zoonk/core/analytics/client";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  type OnboardingAttempt,
  startOnboardingAttempt,
} from "@zoonk/learn/onboarding/entry/attempt-clock";
import { carryPastedMaterial } from "@zoonk/learn/onboarding/entry/carried-material";
import { handOffGoal, sendGoal } from "@zoonk/learn/onboarding/entry/understanding-start";
import { type StartUnderstandingOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { safeAsync } from "@zoonk/utils/error";

/** Loaded on the first tap, so the page doesn't ship the account and actions code to visitors who only read. */
async function sendHomeGoal({
  attempt,
  goal,
  language,
}: {
  attempt: OnboardingAttempt;
  goal: string;
  language: string;
}): Promise<StartUnderstandingOutcome> {
  const { data: actions } = await safeAsync(
    () => import("@/app/[lang]/(app)/(onboarding)/start/understanding-client-actions"),
  );

  if (!actions) {
    return { status: "failed" };
  }

  return sendGoal({ attempt, goal, language, understanding: actions.WEB_UNDERSTANDING_ACTIONS });
}

/**
 * `/start` opens at once and shows the goal on its way, then what was understood or what went wrong.
 * Words a paste would have made material (a long text, a lone link), such as a paste made before the
 * box's code arrived, open Start with them as material instead.
 */
export function useSendGoal() {
  const locale = useAppLocale();
  const router = useRouter();

  return (goal: string) => {
    if (carryPastedMaterial({ files: [], selectionLength: 0, text: goal, words: "" })) {
      router.push("/start");
      return;
    }

    const attempt = startOnboardingAttempt({ hasAttachment: false, track: trackEvent });

    handOffGoal({
      attemptId: attempt.id,
      goal,
      outcome: sendHomeGoal({ attempt, goal, language: locale }),
    });

    router.push("/start");
  };
}
