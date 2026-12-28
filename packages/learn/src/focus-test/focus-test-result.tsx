"use client";

import { type FocusTestView } from "@zoonk/core/learner/placement/focus-test-contract";
import { Button } from "@zoonk/ui/components/button";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { OnboardingDescription } from "../onboarding/onboarding-frame";
import { TestOutcome } from "../onboarding/test-outcome";
import { type TestPressed } from "../placement-test/test-offer";
import { FullTestRow, PlanFocusRow } from "./focus-test-plan-rows";
import {
  type FocusTestPlanActions,
  FocusTestProposal,
  type ProposalAnswer,
  useProposalAnswer,
} from "./focus-test-proposal";
import { FocusComparison, FocusFact, OtherSubjects } from "./focus-test-subjects";
import { useResultWords } from "./use-result-line";

export type FocusTestHost = "onboarding" | "plan";

function AnswerLead({
  answer,
  onUndo,
  undoing,
}: {
  answer: ProposalAnswer;
  onUndo: () => void;
  undoing: boolean;
}) {
  const t = useExtracted();
  const words = useResultWords();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
      <OnboardingDescription role="status">{words.answered(answer.decision)}</OnboardingDescription>

      {answer.decision === "applied" && answer.change.canUndo && (
        <Button
          busy={undoing}
          icon={<Undo2Icon aria-hidden="true" />}
          onClick={onUndo}
          size="sm"
          variant="outline"
        >
          {t("Undo")}
        </Button>
      )}
    </div>
  );
}

function FocusTestResult({
  answer,
  failed,
  focusTest,
  host,
  onContinueTest,
  onDone,
  onUndo,
  plan,
  pressed,
  undoing,
}: {
  /** The learner's answer to the test's proposal on this visit, which the line then says. */
  answer: ProposalAnswer | null;
  failed: boolean;
  focusTest: FocusTestView;
  host: FocusTestHost;
  onContinueTest: () => void;
  onDone: () => void;
  onUndo: () => void;
  plan: FocusTestPlanActions | null;
  pressed: TestPressed;
  undoing: boolean;
}) {
  const t = useExtracted();
  const words = useResultWords();
  const focus = focusTest.checkpoint?.focus ?? null;
  const lessonsSkipped = focusTest.checkpoint?.lessonsSkipped ?? 0;
  const [next] = focusTest.offers;

  return (
    <TestOutcome
      busy={pressed === "main"}
      continueLabel={
        host === "onboarding"
          ? undefined
          : t({
              description:
                "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
              message: "Done",
            })
      }
      disabled={pressed === "other"}
      failed={failed}
      lead={
        answer ? (
          <AnswerLead answer={answer} onUndo={onUndo} undoing={undoing} />
        ) : (
          focusTest.checkpoint?.fromEarlierAnswers && (
            <OnboardingDescription>
              {t("We used your earlier answers, so you don’t need to take this test.")}
            </OnboardingDescription>
          )
        )
      }
      onContinue={onDone}
      subject={t("Focus test")}
      title={words.title({ focus, lessonsSkipped })}
    >
      {focus && (
        <FocusComparison
          applied={answer?.decision === "applied"}
          focus={focus}
          subjects={focusTest.subjects}
        />
      )}
      {focus && lessonsSkipped > 0 && (
        <FocusFact
          label={t({
            description:
              "On the Focus test's result, a small label over how many lessons the plan skips, such as “193 lessons”.",
            message: "Your plan skips",
          })}
        >
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessonsSkipped })}
        </FocusFact>
      )}

      <OtherSubjects
        focusKeys={focus?.rows.map((row) => row.subject.key) ?? []}
        subjects={focusTest.subjects}
      />

      {plan && (
        <ListGroup>
          {focus && plan.changeFocusHref && (
            <PlanFocusRow changeFocusHref={plan.changeFocusHref} focus={focus} />
          )}
          {host === "plan" && next && (
            <FullTestRow offer={next} onContinueTest={onContinueTest} pressed={pressed} />
          )}
        </ListGroup>
      )}
    </TestOutcome>
  );
}

/** The result as its next read will say it: the plan didn't take the suggested focus. */
function withFocusLeftOut(focusTest: FocusTestView): FocusTestView {
  const { checkpoint } = focusTest;

  if (!checkpoint?.focus) {
    return focusTest;
  }

  const state = checkpoint.focus.currentSubjects?.length ? "handPicked" : "declined";
  return { ...focusTest, checkpoint: { ...checkpoint, focus: { ...checkpoint.focus, state } } };
}

/**
 * The test's result. A proposal the learner can still apply asks its question first, on its own
 * screen, and the result that follows says what the answer did.
 */
export function FocusTestCheckpoint({
  failed,
  focusTest,
  host,
  onContinueTest,
  onDone,
  plan,
  pressed,
}: {
  failed: boolean;
  focusTest: FocusTestView;
  host: FocusTestHost;
  onContinueTest: () => void;
  onDone: () => void;
  plan: FocusTestPlanActions | null;
  pressed: TestPressed;
}) {
  const {
    answer,
    decide,
    failed: answerFailed,
    pressed: decision,
    repriced,
  } = useProposalAnswer(plan);

  const focus = focusTest.checkpoint?.focus ?? null;
  const waiting = repriced ?? focus?.proposal;
  const proposal = plan && waiting?.canApply ? waiting : null;

  if (focus && proposal && !answer) {
    return (
      <FocusTestProposal
        failed={answerFailed}
        onDecide={(status) => decide(proposal, status)}
        pressed={decision}
        proposal={proposal}
        repriced={repriced !== null}
        focus={focus}
        subjects={focusTest.subjects}
      />
    );
  }

  const undo = () => {
    if (answer) {
      decide(answer.change, "undone");
    }
  };

  // "Your plan stays as it was" would deny the lessons it just skipped.
  const deniesSkips =
    answer?.decision === "declined" && (focusTest.checkpoint?.lessonsSkipped ?? 0) > 0;

  return (
    <FocusTestResult
      answer={deniesSkips ? null : answer}
      failed={failed || answerFailed}
      focusTest={answer && answer.decision !== "applied" ? withFocusLeftOut(focusTest) : focusTest}
      host={host}
      onContinueTest={onContinueTest}
      onDone={onDone}
      onUndo={undo}
      plan={plan}
      pressed={pressed}
      undoing={decision === "undone"}
    />
  );
}
