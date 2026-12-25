"use client";

import { useLayoutEffect, useReducer, useRef } from "react";
import { takeLessonWritingHandoff } from "./lesson-writing-handoff";
import { type LessonWritingAnswer, askToWriteLesson } from "./lesson-writing-request";

export type LessonRequest = LessonWritingAnswer | { status: "idle" } | { status: "requesting" };

type WritingState = { attempt: number; request: LessonRequest };

type WritingAction = { request: LessonRequest; type: "answered" } | { type: "ask" };

function writingReducer(state: WritingState, action: WritingAction): WritingState {
  if (action.type === "ask") {
    return { attempt: state.attempt + 1, request: { status: "requesting" } };
  }

  return { ...state, request: action.request };
}

/** Loading or mounting the wait never starts AI work. */
export function useLessonWriting(lessonId: string) {
  const [{ attempt, request }, dispatch] = useReducer(writingReducer, {
    attempt: 0,
    request: { status: "idle" },
  });

  const requesting = useRef(false);

  // Before the first paint, and again when Next.js shows a page it kept, whose state is the last visit's.
  useLayoutEffect(() => {
    const answer = takeLessonWritingHandoff(lessonId);

    if (answer) {
      dispatch({ type: "ask" });
      dispatch({ request: answer, type: "answered" });
    }
  }, [lessonId]);

  async function requestAgain() {
    if (requesting.current) {
      return;
    }

    requesting.current = true;
    dispatch({ type: "ask" });

    try {
      dispatch({ request: await askToWriteLesson(lessonId), type: "answered" });
    } finally {
      requesting.current = false;
    }
  }

  async function restart(): Promise<string | null | undefined> {
    const next = await askToWriteLesson(lessonId);
    dispatch({ request: next, type: "answered" });

    if (next.status === "writing") {
      return next.generationId;
    }

    return next.status === "failed" ? null : undefined;
  }

  return { attempt, request, restart, retry: requestAgain, start: requestAgain };
}
