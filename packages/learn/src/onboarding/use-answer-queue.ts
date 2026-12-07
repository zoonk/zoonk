"use client";

import {
  type OnboardingAnswerInput,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { goBackToApp } from "../shell/app-history";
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

type LeaveControl = "close" | "lesson" | "menu";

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
  navigation: Pick<OnboardingNavigation, "replaceSteps" | "toLesson" | "toToday">;
  onboarding: OnboardingView;
}) {
  const [state, setState] = useState<FlowState>(() => ({
    current: onboarding.steps[0] ?? "plan",
    history: getAnsweredScreens(onboarding),
    queue: EMPTY_QUEUE,
    view: onboarding,
  }));

  const [leaving, setLeaving] = useState<LeaveControl | null>(null);
  const leaveRequested = useRef(false);
  const leaveTo = useRef<string | null>(null);

  // The router can keep this screen hidden for the next visit.
  useLayoutEffect(
    () => () => {
      if (leaveRequested.current) {
        leaveRequested.current = false;
        leaveTo.current = null;
        setLeaving(null);
      }
    },
    [],
  );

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
        if (outcome.onboarding.goal.id !== goalId && !leaveRequested.current) {
          navigation.replaceSteps(outcome.onboarding.goal.id);
        }

        setState((previous) =>
          saveAnswer({ id: answer.id, state: previous, view: outcome.onboarding }),
        );

        return;
      }

      leaveRequested.current = false;
      leaveTo.current = null;
      setLeaving(null);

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

  const leave = useEffectEvent(() => {
    if (leaveTo.current) {
      navigation.toLesson(leaveTo.current);
    } else if (!goBackToApp()) {
      navigation.toToday();
    }
  });

  // Answers go out only while setup is on screen, so leaving waits for them; after a failed or
  // refused save it goes at once and drops what didn't save, which the next visit asks again.
  const requestLeave = (control: LeaveControl) => {
    if (state.queue.failed || state.queue.refused) {
      visit.current += 1;
      out.current = null;
      setState((previous) => ({ ...previous, queue: EMPTY_QUEUE }));
    }

    leaveRequested.current = true;
    setLeaving(control);
  };

  const drained = state.queue.answers.length === 0;

  useEffect(() => {
    if (leaving && drained && leaveRequested.current) {
      leave();
    }
  }, [drained, leaving]);

  return {
    /** Takes the answer for the screen shown; one that decides what follows keeps its screen until it's saved. */
    answer: (input: OnboardingAnswerInput) => {
      if (leaveRequested.current) {
        return;
      }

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
    leaveControl: (control: LeaveControl, disabled: boolean) => ({
      busy: leaving === control,
      disabled: disabled || leaving !== null,
      onPress: () => {
        if (disabled || leaveRequested.current) {
          return;
        }

        requestLeave(control);
      },
    }),
    /** Lesson 1 opens from a question once the answers before it are saved, as leaving does. */
    lessonOpening: {
      busy: leaving === "lesson",
      open: (href: string) => {
        if (leaveRequested.current) {
          return;
        }

        leaveTo.current = href;
        requestLeave("lesson");
      },
    },
    leaving: leaving !== null,
    retry: () => setState(retryAnswers),
    setState,
    state,
  };
}
