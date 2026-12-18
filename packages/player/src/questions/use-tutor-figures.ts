"use client";

import { type TeachingChangeView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { use, useCallback, useEffect, useState } from "react";
import { UpdateFigure } from "../lesson/steps/applied-figures";
import {
  type LessonQuestionConnection,
  decideTeachingChangeRequest,
  getLearnedSuggestionRequest,
  getLessonQuestionRequest,
} from "./lesson-question-api";
import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";

const REFRESH_EVERY_MS = 2000;

/** A drawing takes one or two model calls; past this it's given up on for this visit. */
const REFRESH_FOR_MS = 120_000;

/** Reads a question again while its drawing is being made and checked, until it's there or failed. */
export function useRefreshTutorFigures({
  connection,
  dispatch,
  state,
}: {
  connection: LessonQuestionConnection;
  dispatch: (action: LessonQuestionAction) => void;
  state: LessonQuestionState;
}) {
  const drawing = state.questions
    .filter((question) => question.figure?.status === "drawing")
    .map((question) => question.id)
    .join(" ");

  useEffect(() => {
    if (!drawing) {
      return;
    }

    const aborted = new AbortController();
    const started = Date.now();
    const timer: { id?: ReturnType<typeof setTimeout> } = {};

    const refresh = async () => {
      await Promise.all(
        drawing.split(" ").map(async (questionId) => {
          const result = await getLessonQuestionRequest({
            connection,
            questionId,
            signal: aborted.signal,
          });

          if (result.status === "success" && !aborted.signal.aborted) {
            const { figure, teachingChange } = result.data;
            dispatch({ card: { figure, teachingChange }, questionId, type: "cardChanged" });
          }
        }),
      );

      if (!aborted.signal.aborted && Date.now() - started < REFRESH_FOR_MS) {
        timer.id = setTimeout(() => void refresh(), REFRESH_EVERY_MS);
      }
    };

    timer.id = setTimeout(() => void refresh(), REFRESH_EVERY_MS);

    return () => {
      clearTimeout(timer.id);
      aborted.abort();
    };
  }, [connection, dispatch, drawing]);
}

export type DecideTeachingChange = (input: {
  change: TeachingChangeView;
  questionId: string;
  quote: string | null;
  status: "applied" | "undone";
}) => Promise<boolean>;

/** Applies or undoes the change and puts the answer, and its plan change's, on the question. */
export function useDecideTeachingChange({
  connection,
  dispatch,
  getState,
}: {
  connection: LessonQuestionConnection;
  dispatch: (action: LessonQuestionAction) => void;
  getState: () => LessonQuestionState;
}): DecideTeachingChange {
  const update = use(UpdateFigure);

  return useCallback(
    async ({ change, questionId, quote, status }) => {
      const question = getState().questions.find((item) => item.id === questionId);

      const result = await decideTeachingChangeRequest({
        changeId: change.id,
        connection,
        decision: { quote, status, timeZone: getLocalTimeZone() },
      });

      if (result.status === "error") {
        return false;
      }

      const { figure, planChange } = result.data;

      dispatch({
        card: { figure, teachingChange: result.data.change },
        questionId,
        type: "cardChanged",
      });

      const previous = question?.planChange;
      const context = question?.context;

      if (context && (context.kind === "step" || context.kind === "answer") && context.stepId) {
        update?.(context.stepId, result.data);
      }

      if (planChange && previous) {
        dispatch({ change: { ...previous, ...planChange }, type: "planChangeAnswered" });
      }

      return true;
    },
    [connection, dispatch, getState, update],
  );
}

/** The fourth suggestion this learner gets on the screen they ask about; null keeps the comparison. */
export function useLearnedSuggestion({
  connection,
  context,
  enabled,
}: {
  connection: LessonQuestionConnection;
  context: LessonQuestionState["context"];
  enabled: boolean;
}): string | null {
  const stepId = context.kind === "step" ? context.step.id : null;
  const [learned, setLearned] = useState<{ question: string; stepId: string } | null>(null);

  useEffect(() => {
    if (!enabled || !stepId) {
      return;
    }

    const aborted = new AbortController();

    void getLearnedSuggestionRequest({ connection, signal: aborted.signal, stepId }).then(
      (suggestion) => {
        if (!aborted.signal.aborted) {
          setLearned(suggestion ? { question: suggestion.question, stepId } : null);
        }
      },
    );

    return () => aborted.abort();
  }, [connection, enabled, stepId]);

  return learned && learned.stepId === stepId ? learned.question : null;
}
