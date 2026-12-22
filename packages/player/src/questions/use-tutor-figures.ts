"use client";

import { type TeachingChangeView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { use, useCallback, useEffect } from "react";
import { UpdateFigure } from "../lesson/steps/applied-figures-context";
import {
  type LessonQuestionConnection,
  decideTeachingChangeRequest,
  getLessonQuestionRequest,
} from "./lesson-question-api";
import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";

const REFRESH_EVERY_MS = 2000;

/** A drawing takes one or two model calls; past this it's given up on for this visit. */
const REFRESH_FOR_MS = 120_000;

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

            if (figure && teachingChange) {
              dispatch({
                canApply: teachingChange.canApply,
                figure,
                questionId,
                type: "figureRefreshed",
              });
            }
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

  status: "applied" | "undone";
}) => Promise<"failed" | "saved">;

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
    async ({ change, questionId, status }) => {
      const question = getState().questions.find((item) => item.id === questionId);

      const result = await decideTeachingChangeRequest({
        changeId: change.id,
        connection,
        decision: { status },
      });

      if (result.status === "error") {
        return "failed";
      }

      const { figure } = result.data;

      dispatch({
        card: { figure, teachingChange: result.data.change },
        questionId,
        type: "cardChanged",
      });

      const context = question?.context;

      if (context && (context.kind === "step" || context.kind === "answer") && context.stepId) {
        update?.(context.stepId, result.data);
      }

      return "saved";
    },
    [connection, dispatch, getState, update],
  );
}
