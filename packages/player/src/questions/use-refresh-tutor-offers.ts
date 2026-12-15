"use client";

import {
  type LessonQuestionResource,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import { type Dispatch, useEffect, useEffectEvent, useRef } from "react";
import {
  type LessonQuestionConnection,
  getLessonQuestionThreadRequest,
} from "./lesson-question-api";
import { getLessonQuestionScope, getLessonQuestionScopeQuery } from "./lesson-question-scope";
import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";

function followsAllowance({ status, toolOffer }: LessonQuestionResource) {
  return (
    status === "completed" &&
    (toolOffer?.kind === "startGoal" ||
      toolOffer?.kind === "mockExam" ||
      toolOffer?.kind === "conversationCall" ||
      toolOffer?.kind === "plus")
  );
}

/** A checkout can leave the conversation mounted, including offers from earlier pages. */
export function useRefreshTutorOffers({
  connection,
  dispatch,
  shown,
  state,
  target,
}: {
  connection: LessonQuestionConnection;
  dispatch: Dispatch<LessonQuestionAction>;
  shown: boolean;
  state: LessonQuestionState;
  target: TutorTarget;
}) {
  const scope = shown ? getLessonQuestionScope(state.context) : null;
  const visited = useRef(false);

  const refresh = useEffectEvent(async (signal: AbortSignal) => {
    const { context, questions } = state;

    async function readPage(turns: LessonQuestionResource[]) {
      const last = turns.findLastIndex((turn) => followsAllowance(turn));

      if (last === -1) {
        return;
      }

      const result = await getLessonQuestionThreadRequest({
        connection,
        cursor: questions[last + 1]?.id,
        signal,
        target,
        ...getLessonQuestionScopeQuery(context),
      });

      if (signal.aborted || result.status === "error" || !result.data) {
        return;
      }

      const { nextCursor, questions: saved } = result.data;

      for (const turn of saved) {
        if (turn.toolOffer && followsAllowance(turn)) {
          dispatch({ offer: turn.toolOffer, questionId: turn.id, type: "toolOffered" });
        }
      }

      const first = turns.findIndex((turn) => turn.id === nextCursor);

      if (first > 0) {
        await readPage(turns.slice(0, first));
      }
    }

    await readPage(questions);
  });

  useEffect(() => {
    if (!scope) {
      return;
    }

    const current = { request: new AbortController() };

    function onReturn() {
      current.request.abort();

      if (document.visibilityState === "visible") {
        current.request = new AbortController();
        void refresh(current.request.signal);
      }
    }

    if (visited.current) {
      onReturn();
    }

    visited.current = true;
    document.addEventListener("visibilitychange", onReturn);

    return () => {
      current.request.abort();
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [scope]);
}
