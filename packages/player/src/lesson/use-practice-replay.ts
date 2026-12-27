"use client";

import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { useState } from "react";
import { isMissedTry } from "../activities/_utils/hands-on-tools";
import { practiceReady } from "../activities/_utils/practice-controls";
import { getScreenPlace, replayDraft } from "./_utils/lesson-place";
import { fromLocalGrade } from "./_utils/lesson-results";
import { omitKeys } from "./_utils/records";
import { type LessonPlayerActions } from "./lesson-player-context";
import { type LessonScreen, getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAnswer, type LessonStepResult } from "./lesson-player-types";
import { type CheckContext } from "./use-step-grading";

type Replay = {
  /** The try that just didn't work, which stays on the tool as the first time. */
  missed?: LessonStepResult | null;
  initial: LessonPlayerAnswer | null;
  checking?: boolean;
  failed?: boolean;
  position: number;
};

function retainedCells(pairs: Record<string, string>, expected: Record<string, string>) {
  return {
    kind: "assignment" as const,
    pairs: Object.fromEntries(
      Object.entries(pairs).filter(([id, value]) => expected[id] === value),
    ),
  };
}

export function usePracticeReplay({
  dispatch,
  language,
  runtime,
  submitRetry,
}: {
  dispatch: React.Dispatch<LessonPlayerAction>;
  language: string;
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
  const previous = state.answers[step.id];
  const checked = state.results[step.id]?.expected;

  function start() {
    actions.retryStart();

    const original =
      previous?.kind === "activity" ? tool?.retry(content.fields, previous.answer) : null;

    const next =
      content.template === "fillTable" &&
      previous?.kind === "activity" &&
      previous.answer.kind === "assignment" &&
      checked?.kind === "interaction" &&
      checked.answer.kind === "assignment"
        ? retainedCells(previous.answer.pairs, checked.answer.pairs)
        : original;

    setReplay({
      initial: next ? { answer: next, kind: "activity" } : null,
      position: state.position,
    });
  }

  if (!replay || replay.position !== state.position) {
    return { ...runtime, actions: { ...actions, tryAgain: start } };
  }

  const { checking } = replay;
  const draft = replayDraft(state, step.id);

  const answer: LessonPlayerAnswer | null = draft
    ? draft.answer && { answer: draft.answer, kind: "activity" }
    : replay.initial;

  const count = draft?.shown ?? 0;
  const stepId = step.id;

  const attempt: LessonPlayerState = {
    ...state,
    answers: answer ? { ...state.answers, [step.id]: answer } : omitKeys(state.answers, [step.id]),
    checkFailed: Boolean(replay.failed),
    missedTry: replay.missed ?? null,
    phase: checking ? "checking" : "playing",
    results: omitKeys(state.results, [step.id]),
    revealed: { ...state.revealed, [step.id]: count },
    reviewing: true,
  };

  const shown = { ...attempt, localPlace: { ...getScreenPlace(attempt, step, true), draft } };
  const next = getLessonScreen(shown);

  const local: LessonPlayerActions = {
    ...actions,
    check: () => {
      if (checking || answer?.kind !== "activity" || !practiceReady(step.content, answer.answer)) {
        return;
      }

      const graded = gradeStepAnswer({ answer, language, step });

      if (graded && isMissedTry({ answer, isCorrect: graded.isCorrect, step })) {
        setReplay({ ...replay, failed: false, missed: fromLocalGrade(graded) });
        return;
      }

      const pending = { ...replay, checking: true, failed: false, missed: null };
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
    editPractice: (_, key, value, waits) => {
      if (!checking) {
        dispatch({
          answer,
          edit: { key, value },
          shown: count,
          stepId,
          type: "retryEdited",
          waits,
        });
      }
    },
    goBack: () => {
      if (!checking) {
        setReplay(null);
      }
    },
    hintShown: (_, nextCount) =>
      dispatch({ answer, shown: nextCount ?? count, stepId, type: "retryEdited" }),
    selectAnswer: (_, value) => {
      if (!checking) {
        setReplay({ ...replay, missed: null });
        dispatch({ answer: value, shown: count, stepId, type: "retryEdited" });
      }
    },
    tryAgain: () => (replay.missed ? setReplay({ ...replay, missed: null }) : start()),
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
