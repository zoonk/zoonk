"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { safeAsync } from "@zoonk/utils/error";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { type LimitText } from "../../_components/comes-back-words";
import { received } from "../../_components/help-limit-notice";
import { usePlayMissionDone } from "../../missions/mission-done-context";
import { type GoalError, useGoalLimitWords } from "../goal-errors";
import { type CreateGoalsOutcome, needsAccountFor } from "../onboarding-actions";

type CreatedGoals = Extract<CreateGoalsOutcome, { status: "created" }>;

function useCreateError() {
  const t = useExtracted();
  const limitWords = useGoalLimitWords();

  return (outcome: Exclude<CreateGoalsOutcome, { status: "created" }>): LimitText =>
    outcome.status === "limitReached"
      ? limitWords(outcome)
      : t("We couldn’t save your goal. Try again in a moment.");
}

/** A goal made while its screen was hidden (the learner went to another page) opens when they're back on it. */
export function useGoalCreation() {
  const createError = useCreateError();
  const playMissionDone = usePlayMissionDone();
  const [error, setError] = useState<GoalError | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const shown = useRef<(() => boolean) | null>(null);
  const madeWhileHidden = useRef<(() => void) | null>(null);

  useEffect(() => {
    shown.current = currentVisit();
    const open = madeWhileHidden.current;
    madeWhileHidden.current = null;
    open?.();

    return () => {
      shown.current = null;
    };
  }, []);

  const create = ({
    onCreated,
    onLimit,
    run,
  }: {
    onCreated: (created: CreatedGoals) => void;
    onLimit?: () => void;
    run: () => Promise<CreateGoalsOutcome>;
  }) => {
    const here = currentVisit();
    shown.current = here;
    setIsCreating(true);
    setError(null);

    void safeAsync(run).then(({ data }) => {
      setIsCreating(false);
      const outcome: CreateGoalsOutcome = data ?? { status: "failed" };

      if (outcome.status === "created") {
        const open = () => playMissionDone(outcome.onboardingMissions, () => onCreated(outcome));

        if (shown.current?.()) {
          open();
        } else {
          madeWhileHidden.current = open;
        }

        return;
      }

      if (!here()) {
        return;
      }

      setError({
        limit:
          outcome.status === "limitReached"
            ? received({ availableAt: outcome.availableAt, reason: outcome.reason })
            : undefined,
        message: createError(outcome),
        needsAccount: outcome.status === "limitReached" && needsAccountFor(outcome.reason),
      });

      if (outcome.status === "limitReached") {
        onLimit?.();
      }
    });
  };

  const clearActiveGoalsError = (draft: OnboardingDraftView) => {
    if (draft.activeGoalsLeft !== 0) {
      setError((current) => (current?.limit?.reason === "activeGoals" ? null : current));
    }
  };

  return {
    clearActiveGoalsError,
    clearError: () => setError(null),
    create,
    error,
    isCreating,
    setError,
  };
}
