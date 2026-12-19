"use client";

import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { useState } from "react";
import { practiceReady } from "../activities/_utils/practice-controls";
import { getScreenPlace } from "./_utils/lesson-place";
import { omitKeys } from "./_utils/records";
import { type LessonPlayerActions } from "./lesson-player-context";
import { type LessonScreen, getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAnswer } from "./lesson-player-types";
import { type CheckContext } from "./use-step-grading";

type Replay = {
  shown?: number;
  answer: LessonPlayerAnswer | null;
  checking?: boolean;
  failed?: boolean;
  position: number;
};

export function usePracticeReplay({
  runtime,
  submitRetry,
}: {
  runtime: {
    state: LessonPlayerState;
    played: LessonPlayerState;
    screen: LessonScreen;
    actions: LessonPlayerActions;
  };
  submitRetry: (check: CheckContext) => Promise<boolean>;
}) {
  const [replay, setReplay] = useState<Replay | null>(null);
  const { screen, actions, state } = runtime;
  const { step } = screen;

  if (step?.kind !== "activity" || screen.practice?.view !== "debrief") {
    if (replay) {
      setReplay(null);
    }

    return runtime;
  }

  const { content } = step;
  const tool = getActivityTemplate(content.template);
  const previous = replay?.position === state.position ? replay.answer : state.answers[step.id];

  function start() {
    const next =
      previous?.kind === "activity" ? tool?.retry(content.fields, previous.answer) : null;

    setReplay({
      answer: next ? { answer: next, kind: "activity" } : null,
      position: state.position,
    });
  }

  if (!replay || replay.position !== state.position) {
    return { ...runtime, actions: { ...actions, tryAgain: start } };
  }

  const { answer, checking } = replay;

  const attempt: LessonPlayerState = {
    ...state,
    answers: answer ? { ...state.answers, [step.id]: answer } : omitKeys(state.answers, [step.id]),
    checkFailed: Boolean(replay.failed),
    phase: checking ? "checking" : "playing",
    results: omitKeys(state.results, [step.id]),
    revealed: { ...state.revealed, [step.id]: replay.shown ?? 0 },
    reviewing: true,
  };

  const shown = { ...attempt, localPlace: getScreenPlace(attempt, step, true) };
  const next = getLessonScreen(shown);

  const local: LessonPlayerActions = {
    ...actions,
    check: () => {
      if (checking || answer?.kind !== "activity" || !practiceReady(step.content, answer.answer)) {
        return;
      }

      const pending = { ...replay, checking: true, failed: false };
      setReplay(pending);

      void submitRetry({ answer, step })
        .catch(() => false)
        .then((saved) => {
          setReplay((current) => {
            if (current !== pending) {
              return current;
            }

            return saved ? null : { ...replay, failed: true };
          });
        });
    },
    goBack: () => {
      if (!checking) {
        setReplay(null);
      }
    },
    hintShown: (_, count) => setReplay({ ...replay, shown: count }),
    selectAnswer: (_, value) => {
      if (!checking) {
        setReplay({ ...replay, answer: value });
      }
    },
    tryAgain: start,
  };

  return {
    ...runtime,
    actions: local,
    screen: {
      ...next,
      canGoBack: !checking,
      hyperdriveStreak: null,
      practicingAgain: true,
      progress: screen.progress,
      segments: screen.segments,
    },
    state: shown,
  };
}
