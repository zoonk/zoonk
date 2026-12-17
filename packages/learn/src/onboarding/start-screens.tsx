"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useLayoutEffect, useOptimistic, useRef } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useDraftGoals } from "./entry/draft-goals";
import { GoalExamples } from "./entry/goal-examples";
import { type StartAttachment, type useStartMaterial } from "./entry/material-goal";
import { type MaterialIntent } from "./entry/material-intent";
import { type useGoalCreation } from "./entry/use-goal-creation";
import { OnboardingHowItWorks } from "./how-it-works";
import { showAfterSend, useAfterSendScreens, usePreloadAfterSend } from "./load-after-send";
import { type OnboardingActions, type OnboardingNavigation } from "./onboarding-actions";
import { useOnboardingSection } from "./onboarding-host";
import { type StartState, getScreenKey } from "./start-state";
import { useFocusTitleOnNewScreen } from "./use-focus-title";

/** Embedded in another page, the goal box has no room for examples, so they go beside it. */
function SectionExamples({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (goal: string) => void;
}) {
  return useOnboardingSection() ? <GoalExamples disabled={disabled} onPick={onPick} /> : null;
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
  const { screens } = useAfterSendScreens();

  if (!screens) {
    return null;
  }

  if (state.kind === "choose") {
    return <screens.MaterialIntentScreen items={items} onChoose={onChoose} />;
  }

  return state.kind === "questions" ? (
    <screens.MaterialQuestions
      ask={ask}
      buddy={buddy}
      firstQuestion={state.firstQuestion}
      input={question}
      sources={items}
    />
  ) : null;
}

/** Beside the box: the examples (when the box has no room for them) and how it works. */
export function StartRail({
  examples,
  hasAccount,
}: {
  examples?: Pick<ReturnType<typeof useExamplesThroughBox>, "pick" | "waiting">;
  hasAccount: boolean;
}) {
  return (
    <>
      {examples && <SectionExamples disabled={examples.waiting} onPick={examples.pick} />}
      <OnboardingHowItWorks hasAccount={hasAccount} />
    </>
  );
}

/**
 * An example beside the box goes through the box's own send, so material still on its way, or held
 * on this device, goes with it. While a sent goal waits for that material, the examples hold, as
 * the box does: the goal goes as the box shows it.
 */
export function useExamplesThroughBox(
  submit: (sent: { attached: StartAttachment[]; typed: string }) => void,
) {
  const boxSend = useRef<((words: string) => void) | null>(null);
  const [waiting, showWaiting] = useOptimistic(false);

  return {
    box: {
      onSendReady: (send: (words: string) => void) => {
        boxSend.current = send;
      },
      showWaiting,
      waiting,
    },
    pick: (typed: string) =>
      boxSend.current ? boxSend.current(typed) : submit({ attached: [], typed }),
    waiting,
  };
}

/**
 * Loads the screens a send leads to once the page is idle, and focuses the title of the screen
 * shown. A move to one of them waiting for its code is dropped if the flow moved on meanwhile.
 */
export function useStartScreens(state: StartState) {
  const shown = useRef(state);

  usePreloadAfterSend();

  useFocusTitleOnNewScreen(
    getScreenKey({ readShown: useAfterSendScreens().screens !== null, state }),
  );

  useLayoutEffect(() => {
    shown.current = state;
  });

  return (move: () => void) => {
    const asked = shown.current;

    showAfterSend(() => {
      if (shown.current === asked) {
        move();
      }
    });
  };
}
