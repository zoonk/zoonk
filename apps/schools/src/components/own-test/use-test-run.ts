"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { getServerTime, hearServerTime } from "@/offline/server-time";
import { type UnsentAnswer, keepUnsent, readUnsent } from "@/offline/unsent-answers";
import { type ShownTestQuestion, type TestAnswer } from "@zoonk/core/schools/tests/own-questions";
import { type TestToTake } from "@zoonk/core/schools/tests/own-test";
import { BEAT_MS } from "@zoonk/core/schools/tests/test-rules";
import { useEffect, useEffectEvent, useRef, useState } from "react";

const TRY_AGAIN_MS = 4000;
/** Long enough that a number half typed isn't an answer. */
const TYPING_MS = 1200;

type Beat = { isOver: boolean; leftMs: number | null; next: ShownTestQuestion | null; now: string };

export type OpenTest = NonNullable<TestToTake["open"]>;

function toDeadline(leftMs: number | null): number | null {
  return leftMs === null ? null : Date.now() + leftMs;
}

function readAnswers({ questions }: OpenTest): Map<string, TestAnswer> {
  return new Map(questions.flatMap(({ own, questionId }) => (own ? [[questionId, own]] : [])));
}

/** Whether what this device kept was said after what the school has. */
function isNewerThan({ questions }: OpenTest, [questionId, { at }]: [string, UnsentAnswer]) {
  return at > (questions.find((one) => one.questionId === questionId)?.saidAt ?? "");
}

/** What an earlier page said and couldn't send, unless something newer was said since, here or elsewhere. */
async function readEarlier(open: OpenTest, said: ReadonlyMap<string, UnsentAnswer>) {
  const left = await readUnsent(open.workId);
  return left.filter((one) => !said.has(one[0]) && isNewerThan(open, one));
}

/** A question whose answer they cleared has none. */
function addAnswers(
  answers: ReadonlyMap<string, TestAnswer>,
  said: readonly (readonly [string, Pick<UnsentAnswer, "answer">])[],
): Map<string, TestAnswer> {
  const all = new Map<string, TestAnswer | null>([
    ...answers,
    ...said.map(([questionId, { answer }]) => [questionId, answer] as const),
  ]);

  return new Map([...all].flatMap(([id, answer]) => (answer ? [[id, answer] as const] : [])));
}

type NewAnswers = Parameters<typeof addAnswers>[1];

/** `found` is the questions whose answer this device had kept, which turns up once the page is already there. */
function useAnswers(open: OpenTest) {
  const [answers, setAnswers] = useState(() => readAnswers(open));
  const [found, setFound] = useState<ReadonlySet<string>>(new Set());
  const add = (said: NewAnswers) => setAnswers((before) => addAnswers(before, said));

  const addFound = (kept: NewAnswers) => {
    add(kept);
    setFound(new Set(kept.map(([questionId]) => questionId)));
  };

  return { add, addFound, answers, found };
}

function sayNow(answer: TestAnswer | null, durationMs: number): UnsentAnswer {
  return { answer, at: getServerTime(), durationMs, submissionId: crypto.randomUUID() };
}

type Said = { answer: TestAnswer | null; isTyped: boolean; questionId: string };

/** Which question is on the screen, and for how long. */
function useQuestionTime() {
  const shownAt = useRef(0);

  const start = () => {
    shownAt.current = performance.now();
  };

  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  return { read: () => Math.round(performance.now() - shownAt.current), start };
}

/** One thing to do a moment from now, unless something newer is said before. */
function useSoon() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  return {
    start: (act: () => void, wait: number) => {
      stop();
      timer.current = setTimeout(act, wait);
    },
    stop,
  };
}

/** Says the page is still there, at once when it comes back in sight or online, and tries again what didn't get through. */
function useBeats({ onAgain, onBeat }: { onAgain: () => void; onBeat: () => void }) {
  const again = useEffectEvent(onAgain);
  const beat = useEffectEvent(onBeat);

  useEffect(() => {
    const beating = setInterval(() => beat(), BEAT_MS);
    const trying = setInterval(() => again(), TRY_AGAIN_MS);
    const back = () => beat();
    document.addEventListener("visibilitychange", back);
    globalThis.addEventListener("online", back);

    return () => {
      clearInterval(beating);
      clearInterval(trying);
      document.removeEventListener("visibilitychange", back);
      globalThis.removeEventListener("online", back);
    };
  }, []);
}

/**
 * A test being taken. The server keeps the time and every answer: this page says it's still there, hears how
 * much is left, and sends what's said until it's saved. An answer waits for the line and never for the screen,
 * and leaves this device only once the school has it or the test is over.
 */
export function useTestRun({
  isFirst,
  now: openedAt,
  open,
}: {
  isFirst: boolean;
  /** When the page was made, by the server's clock. */
  now: string;
  open: OpenTest;
}) {
  const { workId } = open;
  const [questions, setQuestions] = useState(open.questions);
  const [deadline, setDeadline] = useState(() => toDeadline(open.leftMs));
  const [isOver, setIsOver] = useState(false);
  /** It ended with something they said that never got there, so it isn't all handed in. */
  const [hasLost, setHasLost] = useState(false);
  const [isUnsent, setIsUnsent] = useState(false);
  /** Their session ended, or another student's began here. What's unsent waits on this device for them. */
  const [isSignedOut, setIsSignedOut] = useState(false);

  const { add, addFound, answers, found } = useAnswers(open);

  /** Said and not saved yet, by question. The last thing said is the one that's sent. */
  const waiting = useRef(new Map<string, UnsentAnswer>());
  const sending = useRef<Promise<boolean> | null>(null);
  const soon = useSoon();
  const questionTime = useQuestionTime();

  const hear = (beat: Beat) => {
    hearServerTime(beat.now);
    setDeadline(toDeadline(beat.leftMs));

    if (beat.isOver) {
      setHasLost((before) => before || waiting.current.size > 0);
      waiting.current.clear();
      keepUnsent({ unsent: waiting.current, workId });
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

      if (saved.status !== "ready" && saved.status !== "refused") {
        setIsSignedOut(true);
        return false;
      }

      const isIn = saved.status === "ready" ? !saved.data.isOver : saved.reason === "otherQuestion";

      if (isIn && waiting.current.get(questionId) === said) {
        waiting.current.delete(questionId);
        keepUnsent({ unsent: waiting.current, workId });
      }

      if (saved.status === "ready") {
        hear(saved.data);

        if (isFirst) {
          setQuestions(saved.data.next ? [saved.data.next] : []);
        }
      } else if (saved.reason !== "otherQuestion") {
        // Nobody can answer it anymore, such as after the school year closed.
        hear({ isOver: true, leftMs: 0, next: null, now: said.at });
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

  /** How long the school says is left. Null when nobody's looking or it can't be heard. */
  const beat = async (): Promise<number | null> => {
    if (isOver || isSignedOut || document.visibilityState === "hidden") {
      return null;
    }

    const heard = await changeOwnWork("beatTest", { workId });

    if (heard?.status === "ready") {
      hear(heard.data);
      return heard.data.isOver ? null : heard.data.leftMs;
    }

    if (heard?.status === "signedOut") {
      setIsSignedOut(true);
    }

    return null;
  };

  const takeUp = useEffectEvent(async () => {
    const older = await readEarlier(open, waiting.current);
    older.forEach(([questionId, said]) => waiting.current.set(questionId, said));

    if (older.length > 0) {
      addFound(older);
      await send();
    }
  });

  useEffect(() => {
    hearServerTime(openedAt);
    void takeUp();
  }, [openedAt]);

  useBeats({ onAgain: () => isUnsent && void send(), onBeat: () => void beat() });

  const flush = (): Promise<boolean> => {
    soon.stop();
    return send();
  };

  const handIn = async (): Promise<boolean> => {
    if (!(await flush())) {
      return false;
    }

    const ended = await changeOwnWork("handInTest", { workId });

    if (ended?.status === "ready") {
      setIsOver(true);
    } else if (ended?.status === "signedOut") {
      setIsSignedOut(true);
    }

    return ended?.status === "ready";
  };

  /** The school gives back time nobody was here for, so it's asked first. It ends it by itself for someone whose line is down. */
  const endInTime = async () => {
    if ((await beat()) === 0) {
      await handIn();
    }
  };

  return {
    answers,
    deadline,
    /** Sends what's said now. False when the line is down, and it goes by itself once it's back. */
    flush,
    found,
    handIn,
    hasLost,
    isOver,
    isSignedOut,
    isUnsent,
    questions,
    /**
     * A pick is sent at once. What's typed waits for a pause, or for the next question. What's cleared is taken
     * back, unless nothing was there.
     */
    say: ({ answer, isTyped, questionId }: Said) => {
      if (!answer && !answers.has(questionId)) {
        return;
      }

      if (!answer && isFirst) {
        waiting.current.delete(questionId);
      } else {
        waiting.current.set(questionId, sayNow(answer, questionTime.read()));
      }

      keepUnsent({ unsent: waiting.current, workId });
      add([[questionId, { answer }]]);

      // In the year's first test the next question follows from this one, so it's sent with Next.
      if (!isFirst) {
        soon.start(() => void send(), isTyped ? TYPING_MS : 0);
      }
    },
    /** Another question is on the screen, so its time starts now. */
    startQuestion: questionTime.start,
    timeUp: () => void endInTime(),
  };
}
