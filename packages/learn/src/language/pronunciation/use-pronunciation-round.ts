"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
  type PronunciationRoundResult,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type Recording } from "@zoonk/ui/hooks/use-voice-recorder";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { useMemo, useRef, useState, useTransition } from "react";
import { type TaskSegment } from "../../_components/task-header";
import { type RecordProblem } from "../../speech/record-note";
import {
  type SpokenDispute,
  type SpokenTakeRequests,
  isDisputed,
  openSpokenDispute,
  useSpokenDisputes,
} from "../../speech/spoken-dispute";

export type PronunciationAnswerOutcome =
  | { grade: PronunciationAnswerGrade; status: "graded" }
  | { status: "failed" | "missedStart" | "noSpeech" | "signUpRequired" };

/** `finish` resolves to null when the round didn't go through. */
export type PronunciationRoundActions = {
  /** "I said it right" on a wrong take, and sending that take. */
  spokenTakes?: SpokenTakeRequests;
  answer: (input: {
    attemptId: string;
    audio: Blob;
    durationMs: number;
    micStartupMs?: number;
    reviewId: string;
    roundId: string;
  }) => Promise<PronunciationAnswerOutcome>;
  finish: (roundId: string) => Promise<PronunciationRoundResult | null>;
};

type WordState =
  | { kind: "ready"; notice: RecordProblem | null }
  | { dispute: SpokenDispute | null; grade: PronunciationAnswerGrade; kind: "graded" };

type RoundStep =
  | { index: number; kind: "word"; word: WordState }
  | { kind: "result"; result: PronunciationRoundResult };

/** A sentence's mark on the meter, and the take it came from (null when no take can be disputed). */
type Mark = { segment: TaskSegment; takeId: string | null };

const READY: WordState = { kind: "ready", notice: null };

export function usePronunciationRound({
  actions,
  sentences: initialSentences,
}: {
  actions: PronunciationRoundActions;
  sentences: PronunciationReviewsView["sentences"];
}) {
  const sentences = useFirstValue(initialSentences);
  const roundId = useMemo(() => crypto.randomUUID(), []);
  const [step, setStep] = useState<RoundStep>({ index: 0, kind: "word", word: READY });
  // Read once the round's disputes are in, so a round with nothing counted has no finish.
  const answered = useRef(0);
  const [counted, setCounted] = useState(false);
  const disputes = useSpokenDisputes();
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [failures, setFailures] = useState(0);
  const [missedStartAt, setMissedStartAt] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const index = step.kind === "word" ? step.index : sentences.length;
  const current = sentences[index];

  const count = (change: 1 | -1) => {
    answered.current += change;
    setCounted(answered.current > 0);
  };

  /**
   * Busy from the tap, while the round's disputes land and its end is saved, so no take starts
   * under a round that's ending. A round with nothing counted has no result: by then its last
   * action leaves (`counted`).
   */
  const finish = () => {
    startTransition(async () => {
      const result = await untilNavigation(
        disputes
          .settled()
          .catch(() => null)
          .then(() => (answered.current === 0 ? undefined : actions.finish(roundId))),
      ).catch(() => null);

      if (result === LEFT || result === undefined) {
        return;
      }

      setFailures((failed) => (result ? 0 : failed + 1));

      if (result) {
        setStep({ kind: "result", result });
      }
    });
  };

  const next = () => {
    setMarks((previous) => ({
      ...previous,
      [index]: previous[index] ?? { segment: "read", takeId: null },
    }));

    if (index + 1 < sentences.length) {
      setStep({ index: index + 1, kind: "word", word: READY });
      return;
    }

    finish();
  };

  const record = ({ audio, durationMs, micStartupMs }: Recording) => {
    if (!current) {
      return;
    }

    // After a missed start, grade every later take of this sentence as heard, as lessons do.
    const measured = missedStartAt === index ? undefined : micStartupMs;

    startTransition(async () => {
      // A take counts the round's earlier takes of its sentence, so a dispute still on its way
      // lands first.
      const outcome = await untilNavigation(
        disputes
          .settled()
          .catch(() => null)
          .then(() =>
            actions.answer({
              attemptId: crypto.randomUUID(),
              audio,
              durationMs,
              micStartupMs: measured,
              reviewId: current.id,
              roundId,
            }),
          ),
      ).catch((): PronunciationAnswerOutcome => ({ status: "failed" }));

      if (outcome === LEFT) {
        return;
      }

      if (outcome.status === "missedStart") {
        setMissedStartAt(index);
      }

      if (outcome.status === "graded") {
        count(1);

        setMarks((previous) => ({
          ...previous,
          [index]: {
            segment: outcome.grade.isCorrect ? "right" : "wrong",
            takeId: outcome.grade.disputeId ?? null,
          },
        }));

        const dispute = openSpokenDispute({ audio, disputeId: outcome.grade.disputeId });
        setStep({ index, kind: "word", word: { dispute, grade: outcome.grade, kind: "graded" } });
        return;
      }

      setStep({ index, kind: "word", word: { kind: "ready", notice: outcome.status } });
    });
  };

  /**
   * The server's answer may come once the round has moved on or the learner said it again: a
   * disputed take counts neither way, and clears the mark only while that mark is still its own.
   */
  const changeDispute = (at: number, takeId: string, changed: SpokenDispute | null) => {
    setStep((shown) =>
      shown.kind === "word" &&
      shown.index === at &&
      shown.word.kind === "graded" &&
      shown.word.dispute?.takeId === takeId
        ? { ...shown, word: { ...shown.word, dispute: changed } }
        : shown,
    );

    if (changed?.status === "disputed") {
      count(-1);

      setMarks((previous) =>
        previous[at]?.takeId === takeId
          ? { ...previous, [at]: { segment: "read", takeId } }
          : previous,
      );
    }
  };

  const graded = step.kind === "word" && step.word.kind === "graded" ? step.word : null;

  const dispute = () => {
    const request = actions.spokenTakes?.dispute;
    const shown = graded?.dispute;

    if (!shown || !request) {
      return;
    }

    disputes.send({
      dispute: shown,
      request,
      update: (changed) => changeDispute(index, shown.takeId, changed),
    });
  };

  const segments = sentences.map(
    (_, position): TaskSegment =>
      marks[position]?.segment ?? (position === index ? "current" : "ahead"),
  );

  return {
    /** Whether any take of the round counts, so it has a result to show; until one does, its last action leaves. */
    counted,
    current,
    dispute,
    failures,
    graded,
    index,
    isPending,
    /** The grade the sentence marks: none once the learner disputed it. */
    marked: graded && !isDisputed(graded.dispute) ? graded.grade : null,
    next,
    record,
    retryFinish: finish,
    segments,
    spokenTakes: actions.spokenTakes,
    step,
    tryAgain: () => {
      setMarks(({ [index]: _retried, ...others }) => others);
      setStep({ index, kind: "word", word: READY });
    },
  };
}
