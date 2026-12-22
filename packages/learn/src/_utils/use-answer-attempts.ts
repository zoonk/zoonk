"use client";

import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { type QuestionAnswer } from "@zoonk/core/sessions/contract";
import { useCallback, useRef } from "react";

type Submission = { answer: LessonStepAnswer | QuestionAnswer; key: string | number };

export function useAnswerAttempts() {
  const pending = useRef(new Map<Submission["key"], { answer: string; id: string }>());

  const startAttempt = useCallback(({ answer, key }: Submission) => {
    const value = JSON.stringify(answer);
    const previous = pending.current.get(key);

    const attempt =
      previous?.answer === value ? previous : { answer: value, id: crypto.randomUUID() };

    pending.current.set(key, attempt);

    return {
      confirm() {
        if (pending.current.get(key) === attempt) {
          pending.current.delete(key);
        }
      },
      id: attempt.id,
    };
  }, []);

  return { clearAttempts: () => pending.current.clear(), startAttempt };
}
