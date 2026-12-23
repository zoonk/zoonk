"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState } from "react";
import { SignUpMainLink } from "../../_components/subscribe-gate";
import { type GoalError } from "../goal-errors";
import { GoalOverview, type GoalOverviewPress } from "../goal-overview";
import { type GoalLimit, type OnboardingActions } from "../onboarding-actions";
import { OnboardingActions as OnboardingBar } from "../onboarding-frame";
import { BuddyStep } from "../steps/buddy-step";
import { type UnderstandingDraft } from "../understood/understanding-draft";
import { useCardLimit } from "../understood/understood-limit";
import { GoalErrorMessage } from "./goal-error";
import { GoalLimitBar } from "./goal-limit-notice";

/** Where the goal goes once made: lesson 1, its questions, or its overview after what's required. */
export type GoalStart = GoalOverviewPress | "overview";

function isGoalLeft(guide: NonNullable<OnboardingDraftView["guide"]>): boolean {
  return guide.steps.some((step) => step.key === "goal" && step.state === "current");
}

function overviewBar({
  cardError,
  plusLimit,
  signUpHref,
}: {
  cardError: GoalError | null;
  plusLimit: GoalLimit | null;
  signUpHref: string;
}) {
  if (plusLimit) {
    return <GoalLimitBar limit={plusLimit} words />;
  }

  return cardError?.needsAccount ? (
    <OnboardingBar>
      <SignUpMainLink href={signUpHref} />
    </OnboardingBar>
  ) : undefined;
}

/**
 * One goal read, nothing made of it yet: a first goal picks its buddy, then sees its first mission.
 * A goal with a question it can't be planned without is made at the buddy's Continue, so the
 * question comes before the overview.
 */
export function DraftStart({
  actions,
  buddy,
  card,
  draft,
  error,
  goalLimit,
  hasAccount,
  isCreating,
  onStart,
  signUpHref,
}: {
  actions: Pick<OnboardingActions, "saveBuddy">;
  buddy: { keep: () => void; kept: boolean };
  card: UnderstandingDraft;
  draft: Pick<OnboardingDraftView, "guide">;
  error: GoalError | null;
  goalLimit: GoalLimit | null;
  hasAccount: boolean;
  isCreating: boolean;
  onStart: (start: GoalStart) => void;
  signUpHref: string;
}) {
  const [savingBuddy, setSavingBuddy] = useState(false);
  const [buddyFailures, setBuddyFailures] = useState(0);
  const [pressed, setPressed] = useState<GoalStart | null>(null);
  const { cardError, plusLimit } = useCardLimit({ draft: card, error, goalLimit, hasAccount });
  const [understood] = card.goals;
  const goal = understood?.draft;
  const { guide } = draft;
  const blocked = Boolean(plusLimit) || Boolean(cardError?.needsAccount);

  const start = (next: GoalStart) => {
    setPressed(next);
    onStart(next);
  };

  if (!guide || !goal) {
    return null;
  }

  // A goal made at the buddy's Continue keeps its step until it opens, or until its error shows on the overview.
  if (guide.firstGoal && (!buddy.kept || (isCreating && pressed === "overview"))) {
    return (
      <BuddyStep
        failures={buddyFailures}
        initialBuddy={null}
        onContinue={async (picked) => {
          setSavingBuddy(true);
          const saved = await untilNavigation(actions.saveBuddy(picked));
          setSavingBuddy(false);

          if (saved === LEFT) {
            return;
          }

          if (!saved) {
            setBuddyFailures((count) => count + 1);
            return;
          }

          setBuddyFailures(0);
          buddy.keep();

          if (isGoalLeft(guide)) {
            start("overview");
          }
        }}
        pending={savingBuddy || (isCreating && pressed === "overview")}
      />
    );
  }

  return (
    <GoalOverview
      bar={overviewBar({ cardError, plusLimit, signUpHref })}
      guide={guide}
      instrument={understood?.instrumentChoices.find(({ id }) => id === goal.instrument)}
      kind={goal.kind}
      onPress={start}
      pressed={isCreating && pressed !== "overview" ? pressed : null}
      title={goal.displayName ?? goal.title}
      waits={blocked}
    >
      {!plusLimit && <GoalErrorMessage error={cardError} />}
    </GoalOverview>
  );
}
