"use client";

import {
  type OnboardingAnswerInput,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  EMPTY_QUEUE,
  type FlowState,
  type QueuedAnswer,
  answerStep,
  failAnswer,
  findAnswerToSend,
  getAnsweredScreens,
  markSending,
  refuseAnswer,
  retryAnswers,
  saveAnswer,
} from "./_utils/answered-step";
import { type OnboardingActions, type OnboardingNavigation } from "./onboarding-actions";

/**
 * The steps' state with their answers on their way: an answer shows the next screen at once and goes
 * out behind it, one at a time and in order. A reply from before Start over is dropped.
 */
export function useAnswerQueue({
  actions,
  navigation,
  onboarding,
}: {
  actions: Pick<OnboardingActions, "answer">;
  navigation: Pick<OnboardingNavigation, "replaceSteps">;
  onboarding: OnboardingView;
}) {
  const [state, setState] = useState<FlowState>(() => ({
    current: onboarding.steps[0] ?? "plan",
    history: getAnsweredScreens(onboarding),
    queue: EMPTY_QUEUE,
    view: onboarding,
  }));

  // The answer out now, so a re-run effect never sends it twice; and the visit replies belong to.
  const out = useRef<number | null>(null);
  const visit = useRef(0);

  const send = useEffectEvent(
    async ({ answer, goalId }: { answer: QueuedAnswer; goalId: string }) => {
      const sentIn = visit.current;

      const { data: outcome } = await safeAsync(() =>
        actions.answer({ goalId, input: answer.input }),
      );

      out.current = null;

      if (visit.current !== sentIn) {
        return;
      }

      if (outcome?.status === "saved") {
        // "Pass an exam" moved a language goal to an exam goal: the steps go on at the new goal's page.
        if (outcome.onboarding.goal.id !== goalId) {
          navigation.replaceSteps(outcome.onboarding.goal.id);
        }

        setState((previous) =>
          saveAnswer({ id: answer.id, state: previous, view: outcome.onboarding }),
        );

        return;
      }

      if (outcome?.status === "dayTooShort" || outcome?.status === "refused") {
        const dayTooShort =
          outcome.status === "dayTooShort"
            ? { goals: outcome.goals, minutes: outcome.minutes }
            : null;

        setState((previous) => refuseAnswer({ dayTooShort, id: answer.id, state: previous }));
        return;
      }

      setState(failAnswer);
    },
  );

  useEffect(() => {
    const answer = findAnswerToSend(state.queue);

    if (!answer || out.current === answer.id) {
      return;
    }

    out.current = answer.id;
    setState((previous) => markSending({ id: answer.id, state: previous }));
    void send({ answer, goalId: state.view.goal.id });
  }, [state.queue, state.view.goal.id]);

  return {
    /** Takes the answer for the screen shown; one that decides what follows keeps its screen until it's saved. */
    answer: (input: OnboardingAnswerInput) => {
      const step = state.current;

      setState((previous) =>
        answerStep({
          input,
          state: previous,
          step,
          waits: previous.view.decidesWhatFollows.includes(step),
        }),
      );
    },
    /** Answers not sent yet are dropped, and a reply still on its way changes nothing. */
    dropAnswers: () => {
      visit.current += 1;
      out.current = null;
      setState((previous) => ({ ...previous, queue: EMPTY_QUEUE }));
    },
    retry: () => setState(retryAnswers),
    setState,
    state,
  };
}
