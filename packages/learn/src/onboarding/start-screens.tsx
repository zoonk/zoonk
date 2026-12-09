"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useRef } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useDraftGoals } from "./entry/draft-goals";
import { GoalExamples } from "./entry/goal-examples";
import { type StartAttachment, type useStartMaterial } from "./entry/material-goal";
import { type MaterialIntent, MaterialIntentScreen } from "./entry/material-intent";
import { MaterialQuestions } from "./entry/material-questions";
import { type useGoalCreation } from "./entry/use-goal-creation";
import { OnboardingHowItWorks } from "./how-it-works";
import { type OnboardingActions, type OnboardingNavigation } from "./onboarding-actions";
import { useOnboardingSection } from "./onboarding-host";
import { type StartState } from "./start-state";

/** Embedded in another page, the goal box has no room for examples, so they go beside it. */
function SectionExamples({ onPick }: { onPick: (goal: string) => void }) {
  return useOnboardingSection() ? <GoalExamples onPick={onPick} /> : null;
}

/**
 * A question sent with material is asked of that material, in the learner's own words, so the
 * answer shows the pages it came from; one sent alone starts an explanation.
 */
export function useExplanationStart({
  actions,
  creation,
  material,
  navigation,
  toQuestions,
}: {
  actions: OnboardingActions;
  creation: ReturnType<typeof useGoalCreation>;
  material: Pick<ReturnType<typeof useStartMaterial>, "restore">;
  navigation: OnboardingNavigation;
  toQuestions: (firstQuestion: string) => void;
}) {
  const { createExplanation } = useDraftGoals(actions);

  const startExplanation = ({
    draft,
    question,
  }: {
    draft: OnboardingDraftView;
    question: string;
  }) =>
    creation.create({
      onCreated: navigation.toExplanation,
      run: () => createExplanation({ draft, question }),
    });

  const answerOrExplain = (explained: { draft: OnboardingDraftView; question: string }) => {
    if (explained.draft.sources.length === 0) {
      startExplanation(explained);
      return;
    }

    navigation.showDraft(null);
    material.restore(explained.draft);
    toQuestions(explained.draft.prompt);
  };

  return { answerOrExplain, startExplanation };
}

/** What the learner's material is for, when they sent no words; or what it answers. */
export function MaterialScreen({
  ask,
  buddy,
  items,
  onChoose,
  state,
}: {
  ask: OnboardingActions["askMaterial"];
  buddy?: LearnBuddy | null;
  items: StartAttachment[];
  onChoose: (intent: MaterialIntent) => void;
  state: StartState;
}) {
  if (state.kind === "choose") {
    return <MaterialIntentScreen items={items} onChoose={onChoose} />;
  }

  return state.kind === "questions" ? (
    <MaterialQuestions
      ask={ask}
      buddy={buddy}
      firstQuestion={state.firstQuestion}
      sources={items}
    />
  ) : null;
}

/** Beside the box: the examples (when the box has no room for them) and how it works. */
export function StartRail({
  hasAccount,
  onPick,
}: {
  hasAccount: boolean;
  onPick?: (goal: string) => void;
}) {
  return (
    <>
      {onPick && <SectionExamples onPick={onPick} />}
      <OnboardingHowItWorks hasAccount={hasAccount} />
    </>
  );
}

/**
 * An example beside the box goes through the box's own send, so material still on its way, or held
 * on this device, goes with it.
 */
export function useExamplesThroughBox(
  submit: (sent: { attached: StartAttachment[]; typed: string }) => void,
) {
  const boxSend = useRef<((words: string) => void) | null>(null);

  return {
    onSendReady: (send: (words: string) => void) => {
      boxSend.current = send;
    },
    pick: (typed: string) =>
      boxSend.current ? boxSend.current(typed) : submit({ attached: [], typed }),
  };
}
