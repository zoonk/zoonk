"use client";

import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { useState } from "react";
import { practiceReady } from "../activities/_utils/practice-controls";
import { getScreenPlace } from "./_utils/lesson-place";
import { fromLocalGrade, fromServerCheck } from "./_utils/lesson-results";
import { omitKeys } from "./_utils/records";
import { type LessonPlayerActions } from "./lesson-player-context";
import { type LessonScreen, getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonStepResult,
} from "./lesson-player-types";
import { CHECK_BOUNDS, boundedGrade } from "./use-step-grading";

type Replay = {
  checking?: boolean;
  shown?: number;
  answer: LessonPlayerAnswer | null;
  result?: LessonStepResult;
  position: number;
};

export function usePracticeReplay({
  runtime,
  adapters,
  language,
}: {
  runtime: {
    state: LessonPlayerState;
    played: LessonPlayerState;
    screen: LessonScreen;
    actions: LessonPlayerActions;
  };
  adapters: LessonPlayerAdapters;
  language: string;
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

  const { answer, result } = replay;

  const phase = result ? "feedback" : "playing";

  const attempt: LessonPlayerState = {
    ...state,
    answers: answer ? { ...state.answers, [step.id]: answer } : omitKeys(state.answers, [step.id]),
    phase: replay.checking ? "checking" : phase,
    results: result ? { ...state.results, [step.id]: result } : omitKeys(state.results, [step.id]),
    revealed: { ...state.revealed, [step.id]: replay.shown ?? 0 },
    reviewing: true,
  };

  const shown = { ...attempt, localPlace: getScreenPlace(attempt, step, true) };
  const next = getLessonScreen(shown);

  const local: LessonPlayerActions = {
    ...actions,
    check: () => {
      if (
        replay.checking ||
        result ||
        answer?.kind !== "activity" ||
        !practiceReady(step.content, answer.answer)
      ) {
        return;
      }

      const grade = gradeStepAnswer({ answer, language, step });

      if (!grade) {
        return;
      }

      const fallback = fromLocalGrade(grade);
      const { run } = state;

      if (!grade.answerText || run.status !== "started") {
        setReplay({ ...replay, result: fallback });
        return;
      }

      const pending = { ...replay, checking: true };
      setReplay(pending);

      void boundedGrade(CHECK_BOUNDS.timeoutMs.typed, () =>
        adapters.checkStep({
          answer,
          attemptId: crypto.randomUUID(),
          durationMs: 0,
          runId: run.runId,
          stepId: step.id,
          usedHelp: Boolean(replay.shown),
        }),
      ).then((outcome) => {
        const revised =
          outcome?.status === "checked"
            ? fromServerCheck({ answerText: grade.answerText, result: outcome.result })
            : fallback;

        setReplay((current) => (current === pending ? { ...replay, result: revised } : current));
      });
    },
    continue: () => {
      setReplay(null);
      actions.continue();
    },
    goBack: () => setReplay(null),
    hintShown: (_, count) => setReplay({ ...replay, shown: count }),
    selectAnswer: (_, value) => {
      if (!result && !replay.checking) {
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
      canGoBack: true,
      hyperdriveStreak: null,
      practicingAgain: true,
      progress: screen.progress,
      segments: screen.segments,
    },
    state: shown,
  };
}
