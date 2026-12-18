"use client";

import { type TeachingChangeView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useEffect } from "react";
import {
  type LessonQuestionConnection,
  decideTeachingChangeRequest,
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
  return useCallback(
    async ({ change, questionId, quote, status }) => {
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

      const previous = getState().questions.find(
        (question) => question.id === questionId,
      )?.planChange;

      if (planChange && previous) {
        dispatch({ change: { ...previous, ...planChange }, type: "planChangeAnswered" });
      }

      return true;
    },
    [connection, dispatch, getState],
  );
}
