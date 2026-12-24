"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type ShownTestQuestion, type TestAnswer } from "@zoonk/core/schools/tests/own-questions";
import { type OwnTest } from "@zoonk/core/schools/tests/own-test";
import { BEAT_MS } from "@zoonk/core/schools/tests/test-rules";
import { useEffect, useEffectEvent, useRef, useState } from "react";

const TRY_AGAIN_MS = 4000;
/** Long enough that a number half typed isn't an answer. */
const TYPING_MS = 1200;

type Said = { answer: TestAnswer; durationMs: number; submissionId: string };
type Beat = { isOver: boolean; leftMs: number | null; next: ShownTestQuestion | null };

export type OpenTest = NonNullable<OwnTest["open"]>;

function toDeadline(leftMs: number | null): number | null {
  return leftMs === null ? null : Date.now() + leftMs;
}

/**
 * A test being taken. The server keeps the time and every answer: this page says it's still there, hears how
 * much is left, and sends what's said until it's saved. An answer waits for the line and never for the screen.
 */
export function useTestRun({ isFirst, open }: { isFirst: boolean; open: OpenTest }) {
  const { workId } = open;
  const [questions, setQuestions] = useState(open.questions);
  const [deadline, setDeadline] = useState(() => toDeadline(open.leftMs));
  const [isOver, setIsOver] = useState(false);
  const [isUnsent, setIsUnsent] = useState(false);

  const [answers, setAnswers] = useState(
    () =>
      new Map(open.questions.flatMap(({ own, questionId }) => (own ? [[questionId, own]] : []))),
  );

  /** Said and not saved yet, by question. The last thing said is the one that's sent. */
  const waiting = useRef(new Map<string, Said>());
  const sending = useRef<Promise<boolean> | null>(null);
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownAt = useRef(0);

  const hear = (beat: Beat) => {
    setDeadline(toDeadline(beat.leftMs));

    if (beat.isOver) {
      waiting.current.clear();
      setIsUnsent(false);
      setIsOver(true);
    }
  };

  /** One at a time, so an answer changed twice ends as it was said last. False when the line is down. */
  const sendAll = async (): Promise<boolean> => {
    for (const [questionId, said] of waiting.current) {
      // oxlint-disable-next-line no-await-in-loop -- A slow line carries one at a time.
      const saved = await changeOwnWork("answerTest", { ...said, questionId, workId });

      if (!saved) {
        setIsUnsent(true);
        return false;
      }

      if (waiting.current.get(questionId) === said) {
        waiting.current.delete(questionId);
      }

      if (saved.status === "ready") {
        hear(saved.data);

        if (isFirst) {
          setQuestions(saved.data.next ? [saved.data.next] : []);
        }
      } else {
        // The test isn't theirs to answer anymore, such as after the school year closed.
        setIsOver(true);
      }
    }

    setIsUnsent(false);
    return true;
  };

  /** True once everything said is saved. */
  const send = async (): Promise<boolean> => {
    while (waiting.current.size > 0) {
      const run = sending.current ?? sendAll();
      sending.current = run;
      // oxlint-disable-next-line no-await-in-loop -- What was said meanwhile goes in the next round.
      const isThrough = await run;
      sending.current = null;

      if (!isThrough) {
        return false;
      }
    }

    return true;
  };

  const beat = useEffectEvent(async () => {
    if (isOver || document.visibilityState === "hidden") {
      return;
    }

    const heard = await changeOwnWork("beatTest", { workId });

    if (heard?.status === "ready") {
      hear(heard.data);
    }
  });

  const again = useEffectEvent(() => isUnsent && void send());

  useEffect(() => {
    shownAt.current = performance.now();
    const beating = setInterval(() => void beat(), BEAT_MS);
    const trying = setInterval(() => again(), TRY_AGAIN_MS);
    const back = () => void beat();
    document.addEventListener("visibilitychange", back);
    globalThis.addEventListener("online", back);

    return () => {
      clearInterval(beating);
      clearInterval(trying);
      document.removeEventListener("visibilitychange", back);
      globalThis.removeEventListener("online", back);
    };
  }, []);

  const flush = (): Promise<boolean> => {
    if (typing.current) {
      clearTimeout(typing.current);
      typing.current = null;
    }

    return send();
  };

  const handIn = async (): Promise<boolean> => {
    if (!(await flush())) {
      return false;
    }

    const ended = await changeOwnWork("handInTest", { workId });

    if (ended?.status === "ready") {
      setIsOver(true);
    }

    return ended?.status === "ready";
  };

  return {
    answers,
    deadline,
    /** Sends what's said now. False when the line is down, and it goes by itself once it's back. */
    flush,
    handIn,
    isOver,
    isUnsent,
    questions,
    /** A pick is sent at once. What's typed waits for a pause, or for the next question. */
    say: ({
      answer,
      isTyped,
      questionId,
    }: {
      answer: TestAnswer;
      isTyped: boolean;
      questionId: string;
    }) => {
      const now = performance.now();

      waiting.current.set(questionId, {
        answer,
        durationMs: Math.round(now - shownAt.current),
        submissionId: crypto.randomUUID(),
      });

      setAnswers((before) => new Map(before).set(questionId, answer));

      if (typing.current) {
        clearTimeout(typing.current);
      }

      // In the year's first test the next question follows from this one, so it's sent with Next.
      if (!isFirst) {
        typing.current = setTimeout(() => void send(), isTyped ? TYPING_MS : 0);
      }
    },
    /** Another question is on the screen, so its time starts now. */
    startQuestion: () => {
      shownAt.current = performance.now();
    },
    /** The server ends it by itself for someone whose line is down. */
    timeUp: () => void handIn(),
  };
}
