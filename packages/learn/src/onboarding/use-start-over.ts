"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import { type OnboardingNavigation } from "./onboarding-actions";
import { type useAnswerQueue } from "./use-answer-queue";

/** Start over drops the answers still on their way, then sets the goals aside. */
export function useStartOver({
  actions,
  goalIds,
  navigation,
}: {
  actions: Pick<ReturnType<typeof useAnswerQueue>, "dropAnswers" | "startOver">;
  goalIds: string[];
  navigation: Pick<OnboardingNavigation, "toStart">;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const startOver = () => {
    setFailed(false);
    actions.dropAnswers();

    startTransition(async () => {
      const { data, error } = await safeAsync(() => untilNavigation(actions.startOver(goalIds)));

      if (data === LEFT) {
        return;
      }

      if (error) {
        setFailed(true);
        return;
      }

      navigation.toStart();
    });
  };

  return { clearFailure: () => setFailed(false), failed, pending, startOver };
}
