"use client";

import { type GoalClarification } from "@zoonk/core/goals/goal-clarifications";
import {
  type GoalUnderstandingView,
  type OnboardingDraftView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import { useAppLocale } from "../../_utils/locale";
import { type GoalError } from "../goal-errors";
import {
  type CreateGoalsOutcome,
  type GoalLimit,
  type OnboardingActions,
  type OnboardingRoutes,
  type WaitlistOutcome,
} from "../onboarding-actions";
import { offersChoice } from "../start-state";
import { EditMaterial } from "../understood/edit-material";
import { toGoalCreateInput, toUnderstandingDraft } from "../understood/understanding-draft";
import { UnderstoodScreen } from "../understood/understood-screen";
import { ClarificationStep } from "./clarification-step";
import { useDraftGoals } from "./draft-goals";
import { DraftStart, type GoalStart } from "./draft-start";
import { DeclinedGoal, ExplainGoal, InstrumentGoal } from "./goal-outcomes";
import { JobStep } from "./job-step";
import { getSentGoal } from "./understanding-start";
import { type useDraftActions } from "./use-draft-actions";

type DraftActions = ReturnType<typeof useDraftActions>;

type Creation = {
  error: GoalError | null;
  isCreating: boolean;
  run: (run: () => Promise<CreateGoalsOutcome>, start?: GoalStart) => void;
  startExplanation: (input: { draft: OnboardingDraftView; question: string }) => void;
};

export type DraftStepProps = {
  actions: OnboardingActions;
  /** A first goal's buddy, picked once before its overview. */
  buddy: { keep: () => void; kept: boolean };
  creation: Creation;
  draft: OnboardingDraftView;
  draftActions: DraftActions;
  editing: boolean;
  goalLimit: GoalLimit | null;
  hasAccount: boolean;
  onBack: () => void;
  turn?: number;
  onClarify: (answer: string) => void;
  onCloseCard: () => void;
  onReplace: (sources: OnboardingDraftView["sources"]) => void;
  onRewrite: (words: string) => void;
  routes: OnboardingRoutes;
};

function InstrumentDraft({
  actions,
  creation,
  draft,
  instrument,
  routes,
}: {
  actions: OnboardingActions;
  creation: Creation;
  draft: OnboardingDraftView;
  instrument: string;
  routes: OnboardingRoutes;
}) {
  const locale = useAppLocale();
  const { createMusicianship } = useDraftGoals(actions);
  const [waitlist, setWaitlist] = useState<WaitlistOutcome | null>(null);
  const [isJoining, startJoining] = useTransition();

  return (
    <InstrumentGoal
      error={creation.error}
      goal={draft.prompt}
      instrument={instrument}
      isJoining={isJoining}
      isStarting={creation.isCreating}
      onJoinWaitlist={() =>
        startJoining(async () => {
          const result = await untilNavigation(
            actions.joinWaitlist({ instrument, language: locale }),
          ).catch((): WaitlistOutcome => "failed");

          if (result !== LEFT) {
            setWaitlist(result);
          }
        })
      }
      onStartMusicianship={() => creation.run(() => createMusicianship({ draft, instrument }))}
      signUpHref={routes.signUp}
      waitlist={waitlist}
    />
  );
}

export function ReadDraft({
  actions,
  buddy,
  creation,
  draft,
  draftActions,
  editing,
  goalLimit,
  hasAccount,
  onBack,
  onCloseCard,
  turn,
  onClarify,
  onReplace,
  onRewrite,
  routes,
  understanding: current,
}: DraftStepProps & { understanding: GoalUnderstandingView | GoalClarification }) {
  if ("choices" in current) {
    const answered = "answer" in current ? current.answer : undefined;

    return (
      <ClarificationStep
        key={`${draft.id}:${turn ?? "next"}`}
        choices={current.choices}
        question={current.question}
        initial={answered ?? (current.question ? "" : draft.prompt)}
        onAnswer={current.question ? onClarify : onRewrite}
        pending={creation.isCreating}
        error={creation.error}
        signUpHref={routes.signUp}
      />
    );
  }

  switch (current.status) {
    case "goals": {
      const card = toUnderstandingDraft({
        activeGoalsLeft: draft.activeGoalsLeft,
        timeZone: draft.timeZone,
        understanding: current,
      });

      const choice = offersChoice(draft);

      // Lesson 1 first: the build waits for none of the plan's questions.
      const create = (start?: GoalStart) =>
        creation.run(
          () =>
            actions.createGoals({
              ...toGoalCreateInput(card),
              ...(start === "lesson" && { questionsLater: true }),
            }),
          start,
        );

      return (
        <JobStep editing={editing} goals={card.goals}>
          {({ changing }) =>
            choice && !editing && !changing ? (
              <DraftStart
                actions={actions}
                buddy={buddy}
                card={card}
                draft={draft}
                error={creation.error}
                goalLimit={goalLimit}
                hasAccount={hasAccount}
                isCreating={creation.isCreating}
                onStart={create}
                signUpHref={routes.signUp}
              />
            ) : (
              <UnderstoodScreen
                draft={card}
                editError={draftActions.limit}
                error={creation.error}
                goal={draft.prompt}
                goalLimit={goalLimit}
                hasAccount={hasAccount}
                isCreating={creation.isCreating}
                material={draft}
                materialEditor={
                  hasAccount && (
                    <EditMaterial
                      attach={actions.attach}
                      disabled={creation.isCreating}
                      onSave={onReplace}
                      sources={draft.sources}
                    />
                  )
                }
                onConfirm={() => create()}
                onDone={choice && !changing ? onCloseCard : undefined}
                onRevise={draftActions.revise}
                onRewrite={onRewrite}
                signUpHref={routes.signUp}
              />
            )
          }
        </JobStep>
      );
    }
    case "explain":
      return (
        <ExplainGoal
          error={creation.error}
          goal={draft.prompt}
          isStarting={creation.isCreating || getSentGoal(draft.id) !== null}
          onStart={() => creation.startExplanation({ draft, question: current.question })}
          question={current.question}
          signUpHref={routes.signUp}
        />
      );
    case "instrument":
      return (
        <InstrumentDraft
          actions={actions}
          creation={creation}
          draft={draft}
          instrument={current.instrument}
          routes={routes}
        />
      );
    case "unsafe":
      return <DeclinedGoal goal={draft.prompt} onRetry={onBack} />;
    default:
      return current satisfies never;
  }
}
