"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useDraftGoals } from "./entry/draft-goals";
import { type StartAttachment, type useStartMaterial } from "./entry/material-goal";
import { type MaterialIntent, MaterialIntentScreen } from "./entry/material-intent";
import { MaterialQuestions } from "./entry/material-questions";
import { type useGoalCreation } from "./entry/use-goal-creation";
import { type OnboardingActions, type OnboardingNavigation } from "./onboarding-actions";
import { type StartState } from "./start-state";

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
      onCreated: ({ goalId }) => navigation.toExplanation(goalId),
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
  question,
  state,
}: {
  ask: OnboardingActions["askMaterial"];
  buddy?: LearnBuddy | null;
  items: StartAttachment[];
  onChoose: (intent: MaterialIntent) => void;
  question: React.Ref<HTMLTextAreaElement>;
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
      input={question}
      sources={items}
    />
  ) : null;
}
