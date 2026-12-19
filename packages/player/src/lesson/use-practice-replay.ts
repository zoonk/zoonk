"use client";

import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { useState } from "react";
import {
  controlAnswer,
  controlPositions,
  practiceReady,
} from "../activities/_utils/practice-controls";
import { getScreenPlace } from "./_utils/lesson-place";
import { fromLocalGrade } from "./_utils/lesson-results";
import { omitKeys } from "./_utils/records";
import { type LessonPlayerActions } from "./lesson-player-context";
import { type LessonScreen, getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAnswer, type LessonStepResult } from "./lesson-player-types";

type Replay = {
  shown?: number;
  answer: LessonPlayerAnswer | null;
  result?: LessonStepResult;
  position: number;
};

export function usePracticeReplay({
  runtime,
  language,
}: {
  runtime: {
    state: LessonPlayerState;
    played: LessonPlayerState;
    screen: LessonScreen;
    actions: LessonPlayerActions;
  };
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

  const submitted = state.answers[step.id];
  const last = replay?.answer ?? submitted;
  const { content } = step;

  function start() {
    if (content.template === "board" && last?.kind === "activity") {
      const { limit } = controlPositions(last.answer);
      const { low, high } = content.fields.limits;

      if (limit === low || limit === high) {
        const next = controlAnswer({ day: 0, limit: limit === high ? low : high, previous: limit });
        setReplay({ answer: { answer: next, kind: "activity" }, position: state.position });
        return;
      }
    }

    setReplay({ answer: null, position: state.position });
  }

  if (!replay || replay.position !== state.position) {
    return { ...runtime, actions: { ...actions, tryAgain: start } };
  }

  const { answer, result } = replay;

  const attempt: LessonPlayerState = {
    ...state,
    answers: answer ? { ...state.answers, [step.id]: answer } : omitKeys(state.answers, [step.id]),
    phase: result ? "feedback" : "playing",
    results: result ? { ...state.results, [step.id]: result } : omitKeys(state.results, [step.id]),
    revealed: { ...state.revealed, [step.id]: replay.shown ?? 0 },
    reviewing: true,
  };

  const shown = { ...attempt, localPlace: getScreenPlace(attempt, step, true) };
  const next = getLessonScreen(shown);

  const local: LessonPlayerActions = {
    ...actions,
    check: () => {
      if (result || answer?.kind !== "activity" || !practiceReady(step.content, answer.answer)) {
        return;
      }

      const grade = gradeStepAnswer({ answer, language, step });

      if (grade) {
        setReplay({ ...replay, result: fromLocalGrade(grade) });
      }
    },
    continue: () => {
      setReplay(null);
      actions.continue();
    },
    goBack: () => setReplay(null),
    hintShown: (_, count) => setReplay({ ...replay, shown: count }),
    selectAnswer: (_, value) => {
      if (!result) {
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
