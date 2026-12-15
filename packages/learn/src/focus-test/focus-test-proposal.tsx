"use client";

import {
  type FocusTestFocus,
  type FocusTestSubject,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { type PlanChangeAnswer } from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingSubject,
  OnboardingTitle,
} from "../onboarding/onboarding-frame";
import { type ChangeEffect } from "../plan-diff/change-names";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { FocusComparison } from "./focus-test-subjects";

/** The test's proposal as it arrives, or as the path's answer leaves it. */
export type Proposal = Pick<PathChangeView, "canApply" | "canUndo" | "id"> & {
  effect: ChangeEffect | null;
  quote: string | null;
};
export type Decision = "applied" | "declined" | "undone";
export type ProposalAnswer = { change: Proposal; decision: Decision };

/** What the test's own page can change on the plan; a goal still being set up has none. */
export type FocusTestPlanActions = {
  /** Null while the goal is still being set up, before it has a plan page. */
  changeFocusHref: string | null;
  /** The change as it stands after the answer; null when it wasn't saved. */
  decide: (answer: PlanChangeAnswer) => Promise<PathChangeView | null>;
};

export function useProposalAnswer(plan: FocusTestPlanActions | null) {
  const [answer, setAnswer] = useState<ProposalAnswer | null>(null);
  const [repriced, setRepriced] = useState<Proposal | null>(null);
  const [failed, setFailed] = useState(false);
  const [pressed, setPressed] = useState<Decision | null>(null);
  const [isPending, startTransition] = useTransition();

  const decide = (change: Proposal, status: Decision) => {
    setPressed(status);

    startTransition(async () => {
      const answered = plan
        ? await untilNavigation(
            plan.decide({ changeId: change.id, quote: change.quote, status }),
          ).catch(() => null)
        : null;

      if (answered === LEFT) {
        return;
      }

      setFailed(!answered);

      // Accepted, and still waiting: its numbers moved, so it asks again with today's.
      if (answered && status === "applied" && answered.status === "proposed") {
        setRepriced(answered);
      } else if (answered) {
        setAnswer({ change: answered, decision: status });
      }
    });
  };

  return { answer, decide, failed, pressed: isPending ? pressed : null, repriced };
}

export function FocusTestProposal({
  failed,
  onDecide,
  pressed,
  proposal,
  repriced,
  focus,
  subjects,
}: {
  failed: boolean;
  onDecide: (status: Decision) => void;
  pressed: Decision | null;
  proposal: Proposal;
  repriced: boolean;
  focus: FocusTestFocus;
  subjects: readonly FocusTestSubject[];
}) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions failed={failed}>
          <OnboardingSecondaryButton
            busy={pressed === "declined"}
            disabled={pressed === "applied"}
            onClick={() => onDecide("declined")}
          >
            {t("Not now")}
          </OnboardingSecondaryButton>
          <OnboardingPrimaryButton
            busy={pressed === "applied"}
            disabled={pressed === "declined"}
            onClick={() => onDecide("applied")}
          >
            {t("Change my plan")}
          </OnboardingPrimaryButton>
        </OnboardingActions>
      }
    >
      <OnboardingHeading>
        <OnboardingSubject>{t("Focus test")}</OnboardingSubject>
        <OnboardingTitle>
          {t({
            description:
              "Headline, above a short list of exam subjects: asks the learner whether their study plan should give those subjects more time.",
            message: "Give these subjects more time?",
          })}
        </OnboardingTitle>
        {focus.suggestionChanged === undefined && (
          <OnboardingDescription>
            {t({
              description:
                "How the Focus test picked the subjects listed below it: from the learner's answers to its questions and how many of the exam's questions each subject has.",
              message: "Picked from your answers and how much your exam asks about each.",
            })}
          </OnboardingDescription>
        )}
      </OnboardingHeading>

      <FocusComparison focus={focus} subjects={subjects} />
      <PlanEffectDiff effect={proposal.effect} repriced={repriced} />
    </OnboardingColumn>
  );
}
