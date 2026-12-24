"use client";

import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type Dispatch, useRef, useState } from "react";
import { type HelpLimit } from "../_components/help-limit-notice";
import { type SpokenTakeRequests, type useSpokenDisputes } from "../speech/spoken-dispute";
import {
  type MistakePracticeFeedback,
  type PracticeAction,
  type PracticeStep,
  type createPracticeState,
} from "./mistake-practice-state";

type RecordingInput = { audio: Blob; durationMs: number; micStartupMs?: number };

type RecordingIssue =
  | { status: "missedStart" }
  | { status: "noSpeech" }
  | Extract<HelpLimit, { status: "limitReached" }>
  | { status: "signUpRequired" }
  | { status: "slowDown"; retryAfterSeconds: number };

type PracticeRecordingOutcome =
  | { status: "graded"; feedback: NonNullable<MistakePracticeFeedback>; grade: SpokenAnswerGrade }
  | { status: "failed" }
  | { status: "stale" }
  | RecordingIssue;

export type RecordMistakeAction = (
  input: RecordingInput & {
    attemptId: string;
    practiceDurationMs: number;
    mistakeId: string;
    stepId: string;
    roundId: string;
    runAnswerIds: string[];
  },
) => Promise<PracticeRecordingOutcome>;

export function usePracticeRecording({
  answerIds,
  dispatch,
  elapsedMs,
  index,
  onStale,
  record,
  roundId,
  step,
}: {
  answerIds: string[];
  dispatch: Dispatch<PracticeAction>;
  elapsedMs: () => number;
  index: number;
  onStale: () => void;
  record: RecordMistakeAction | undefined;
  roundId: string;
  step: PracticeStep | null | undefined;
}) {
  const [recordIssue, setRecordIssue] = useState<RecordingIssue | null>(null);

  const recording = useRef<
    (RecordingInput & { attemptId: string; index: number; practiceDurationMs: number }) | null
  >(null);

  // After a missed start, grade every later take for this mistake as heard.
  const missedStartAt = useRef<number | null>(null);

  const sendRecording = async (input: NonNullable<typeof recording.current>) => {
    if (!step?.lesson || !record) {
      return;
    }

    const outcome = await record({
      ...input,
      mistakeId: step.entry.mistakeId,
      roundId,
      runAnswerIds: answerIds,
      stepId: step.lesson.step.id,
    }).catch(() => ({ status: "failed" as const }));

    if (outcome.status === "stale") {
      onStale();
      return;
    }

    if (outcome.status === "graded") {
      dispatch({
        audio: input.audio,
        feedback: outcome.feedback,
        spoken: outcome.grade,
        type: "answered",
      });

      return;
    }

    if (outcome.status !== "failed") {
      setRecordIssue(outcome);

      if (outcome.status === "missedStart") {
        missedStartAt.current = input.index;
      }

      if (outcome.status === "slowDown") {
        dispatch({ type: "answerFailed" });
      } else {
        recording.current = null;
        dispatch({ answer: null, type: "select" });
      }

      return;
    }

    dispatch({ type: "answerFailed" });
  };

  return {
    record: record
      ? ({ micStartupMs, ...input }: RecordingInput) => {
          const measured = micStartupMs !== undefined && missedStartAt.current !== index;

          const pending = {
            ...input,
            ...(measured && { micStartupMs }),
            attemptId: crypto.randomUUID(),
            index,
            practiceDurationMs: elapsedMs(),
          };

          recording.current = pending;
          setRecordIssue(null);

          dispatch({
            answer: { kind: "spokenAnswer", text: "" },
            durationMs: pending.practiceDurationMs,
            sender: "check",
            type: "check",
          });

          void sendRecording(pending);
        }
      : undefined,
    recordIssue,
    reset: () => {
      missedStartAt.current = null;
      recording.current = null;
      setRecordIssue(null);
    },
    retry: () => {
      if (recording.current?.index !== index) {
        return false;
      }

      setRecordIssue(null);
      void sendRecording(recording.current);
      return true;
    },
  };
}

/** "I said it right" on the wrong take in view. */
export function disputeTake({
  dispatch,
  disputes,
  request,
  state: { index, phase },
}: {
  dispatch: Dispatch<PracticeAction>;
  disputes: ReturnType<typeof useSpokenDisputes>;
  request: SpokenTakeRequests["dispute"] | undefined;
  state: ReturnType<typeof createPracticeState>;
}) {
  if (phase.kind !== "feedback" || !phase.dispute || !request) {
    return;
  }

  const { takeId } = phase.dispute;

  disputes.send({
    dispute: phase.dispute,
    request,
    update: (changed) => dispatch({ dispute: changed, index, takeId, type: "disputeChanged" }),
  });
}
