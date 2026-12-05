"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
  type PronunciationRoundResult,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type Recording } from "@zoonk/ui/hooks/use-voice-recorder";
import { useMemo, useState, useTransition } from "react";
import { type TaskSegment } from "../../_components/task-header";
import { type RecordProblem } from "../../speech/record-note";

export type PronunciationAnswerOutcome =
  | { grade: PronunciationAnswerGrade; status: "graded" }
  | { status: "failed" | "missedStart" | "noSpeech" | "signUpRequired" };

/** `finish` resolves to null when the round didn't go through. */
export type PronunciationRoundActions = {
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
  | { grade: PronunciationAnswerGrade; kind: "graded" };

type RoundStep =
  | { index: number; kind: "word"; word: WordState }
  | { kind: "result"; result: PronunciationRoundResult | null };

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
  const [answered, setAnswered] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<number, TaskSegment>>({});
  const [failures, setFailures] = useState(0);
  const [missedStartAt, setMissedStartAt] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const index = step.kind === "word" ? step.index : sentences.length;
  const current = sentences[index];

  const finish = (hasAnswers: boolean) => {
    if (!hasAnswers) {
      setStep({ kind: "result", result: null });
      return;
    }

    startTransition(async () => {
      const result = await actions.finish(roundId).catch(() => null);
      setFailures((count) => (result ? 0 : count + 1));

      if (result) {
        setStep({ kind: "result", result });
      }
    });
  };

  const next = () => {
    setOutcomes((previous) => ({ ...previous, [index]: previous[index] ?? "read" }));

    if (index + 1 < sentences.length) {
      setStep({ index: index + 1, kind: "word", word: READY });
      return;
    }

    finish(answered > 0);
  };

  const record = ({ audio, durationMs, micStartupMs }: Recording) => {
    if (!current) {
      return;
    }

    // After a missed start, grade every later take of this sentence as heard, as lessons do.
    const measured = missedStartAt === index ? undefined : micStartupMs;

    startTransition(async () => {
      const outcome = await actions
        .answer({
          attemptId: crypto.randomUUID(),
          audio,
          durationMs,
          micStartupMs: measured,
          reviewId: current.id,
          roundId,
        })
        .catch((): PronunciationAnswerOutcome => ({ status: "failed" }));

      if (outcome.status === "missedStart") {
        setMissedStartAt(index);
      }

      if (outcome.status === "graded") {
        setAnswered((count) => count + 1);

        setOutcomes((previous) => ({
          ...previous,
          [index]: outcome.grade.isCorrect ? "right" : "wrong",
        }));

        setStep({ index, kind: "word", word: { grade: outcome.grade, kind: "graded" } });
        return;
      }

      setStep({ index, kind: "word", word: { kind: "ready", notice: outcome.status } });
    });
  };

  const segments = sentences.map(
    (_, position): TaskSegment => outcomes[position] ?? (position === index ? "current" : "ahead"),
  );

  return {
    current,
    failures,
    index,
    isPending,
    next,
    record,
    retryFinish: () => finish(true),
    segments,
    step,
    tryAgain: () => {
      setOutcomes(({ [index]: _retried, ...others }) => others);
      setStep({ index, kind: "word", word: READY });
    },
  };
}
