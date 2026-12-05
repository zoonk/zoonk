"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
  type PronunciationRoundResult,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type Recording } from "@zoonk/ui/hooks/use-voice-recorder";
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

/** `said`: the learner said at least one sentence, even if none of it counted. */
type RoundStep =
  | { index: number; kind: "word"; word: WordState }
  | { kind: "result"; result: PronunciationRoundResult | null; said: boolean };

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
  // Read once the round's disputes are in, so a round of only disputed takes skips its finish.
  const answered = useRef(0);
  const said = useRef(false);
  const disputes = useSpokenDisputes();
  const [outcomes, setOutcomes] = useState<Record<number, TaskSegment>>({});
  const [failures, setFailures] = useState(0);
  const [missedStartAt, setMissedStartAt] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const index = step.kind === "word" ? step.index : sentences.length;
  const current = sentences[index];

  const finish = async () => {
    await disputes.settled();

    if (answered.current === 0) {
      setStep({ kind: "result", result: null, said: said.current });
      return;
    }

    startTransition(async () => {
      const result = await actions.finish(roundId).catch(() => null);
      setFailures((count) => (result ? 0 : count + 1));

      if (result) {
        setStep({ kind: "result", result, said: true });
      }
    });
  };

  const next = () => {
    setOutcomes((previous) => ({ ...previous, [index]: previous[index] ?? "read" }));

    if (index + 1 < sentences.length) {
      setStep({ index: index + 1, kind: "word", word: READY });
      return;
    }

    void finish();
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
        answered.current += 1;
        said.current = true;

        setOutcomes((previous) => ({
          ...previous,
          [index]: outcome.grade.isCorrect ? "right" : "wrong",
        }));

        const dispute = openSpokenDispute({ audio, disputeId: outcome.grade.disputeId });
        setStep({ index, kind: "word", word: { dispute, grade: outcome.grade, kind: "graded" } });
        return;
      }

      setStep({ index, kind: "word", word: { kind: "ready", notice: outcome.status } });
    });
  };

  /** The server's answer may come once the round has moved on: a disputed take counts neither way. */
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
      answered.current -= 1;
      setOutcomes((previous) => ({ ...previous, [at]: "read" }));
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
    (_, position): TaskSegment => outcomes[position] ?? (position === index ? "current" : "ahead"),
  );

  return {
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
    retryFinish: () => void finish(),
    segments,
    spokenTakes: actions.spokenTakes,
    step,
    tryAgain: () => {
      setOutcomes(({ [index]: _retried, ...others }) => others);
      setStep({ index, kind: "word", word: READY });
    },
  };
}
