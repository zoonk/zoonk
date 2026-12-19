"use client";

import { type MistakePlaceInput } from "@zoonk/core/mistakes/contract";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type Dispatch, useEffect, useEffectEvent, useReducer, useRef, useState } from "react";
import { useQuestionClock } from "../_utils/use-activity-clock";
import { type SpokenTakeRequests, useSpokenDisputes } from "../speech/spoken-dispute";
import { type AnswerSender, getSentDurationMs } from "./drill/drill-types";
import {
  type MistakePracticeAnswer,
  type MistakePracticeFeedback,
  type MistakePracticeSummary,
  type PracticeAction,
  type PracticeAnswer,
  type PracticeBatch,
  type SentPracticeAnswer,
  createPracticeState,
  practiceReducer,
  toPracticeAnswer,
} from "./mistake-practice-state";
import { type RecordMistakeAction, usePracticeRecording } from "./use-practice-recording";

const NOT_SURE: PracticeAnswer = { dontKnow: true };

/**
 * Each answer carries the run's earlier ones, so a run left halfway still counts; `finish` counts
 * it once more at the end, also with no answers: a day's block needs it to complete. `again` reads
 * a fresh batch in the run's scope.
 */
export type MistakePracticeActions = {
  record?: RecordMistakeAction;
  /** "I said it right" on a wrong spoken replay, and sending that take. */
  spokenTakes?: SpokenTakeRequests;
  savePlace?: (
    input: Pick<MistakePlaceInput, "draft" | "mistakeId" | "roundId">,
  ) => Promise<unknown>;
  acknowledgeIdeas: (input: { mistakeId: string; roundId: string }) => Promise<unknown>;
  again: () => Promise<PracticeBatch | null>;
  answer: (answer: MistakePracticeAnswer) => Promise<MistakePracticeFeedback | "stale">;
  finish: (run: {
    answerIds: string[];
    roundId: string;
  }) => Promise<MistakePracticeSummary | "stale" | null>;
};

/** Records a take once the run's disputes still on their way have landed. */
function afterDisputes(
  disputes: ReturnType<typeof useSpokenDisputes>,
  record: RecordMistakeAction,
): RecordMistakeAction {
  return async (input) => {
    await disputes.settled();
    return record(input);
  };
}

type LoadBatch = { actions: MistakePracticeActions; replaceBatch: (next: PracticeBatch) => void };

function usePracticeAgain({ actions, replaceBatch }: LoadBatch) {
  const [again, setAgain] = useState<"failed" | "idle" | "loading">("idle");

  const practiceAgain = async () => {
    setAgain("loading");
    const next = await actions.again().catch(() => null);

    if (!next) {
      setAgain("failed");
      return;
    }

    setAgain("idle");
    replaceBatch(next);
  };

  return { failed: again === "failed", loading: again === "loading", start: practiceAgain };
}

function usePracticeFinish({
  actions,
  dayBlock,
  dispatch,
  disputes,
  replaceBatch,
  state,
}: LoadBatch & {
  dayBlock: boolean;
  dispatch: Dispatch<PracticeAction>;
  disputes: ReturnType<typeof useSpokenDisputes>;
  state: ReturnType<typeof createPracticeState>;
}) {
  const finish = useEffectEvent(async () => {
    if (state.steps.length === 0 && !dayBlock) {
      dispatch({ summary: null, type: "ended" });
      return;
    }

    await disputes.settled();

    const summary = await actions
      .finish({ answerIds: state.answerIds, roundId: state.roundId })
      .catch(() => null);

    if (summary === "stale") {
      const next = await actions.again().catch(() => null);

      if (
        next &&
        (next.practice.length > 0 ||
          next.progress.length > state.index ||
          (!dayBlock && next.progress.length === 0))
      ) {
        replaceBatch(next);
      } else {
        dispatch({ type: "finishFailed" });
      }

      return;
    }

    dispatch(summary ? { summary, type: "ended" } : { type: "finishFailed" });
  });

  useEffect(() => {
    if (state.phase.kind === "ending") {
      void finish();
    }
  }, [state.phase]);
}

type Attempt = { answer: string; id: string; index: number };

function practiceAttempt(previous: Attempt | null, index: number, answer: PracticeAnswer): Attempt {
  const value = JSON.stringify(answer);

  return previous?.index === index && previous.answer === value
    ? previous
    : { answer: value, id: crypto.randomUUID(), index };
}

function usePracticeRefresh({
  actions,
  dispatch,
  replaceBatch,
  staleRef,
  state,
}: LoadBatch & {
  dispatch: Dispatch<PracticeAction>;
  staleRef: { current: boolean };
  state: ReturnType<typeof createPracticeState>;
}) {
  const t = useExtracted();

  return async function refresh() {
    staleRef.current = true;
    const next = await actions.again().catch(() => null);

    if (!next) {
      dispatch({ type: "answerFailed" });
      return;
    }

    if (next.roundId === state.roundId && next.progress.length > state.index) {
      showSuccessToast(t("You already answered this question."));
    }

    replaceBatch(next);
  };
}

function practicePlace(
  actions: MistakePracticeActions,
  step: ReturnType<typeof createPracticeState>["steps"][number] | undefined,
  roundId: string,
) {
  return (draft: MistakePlaceInput["draft"]) => {
    if (step?.lesson?.step.kind === "activity" && step.lesson.step.content.practice) {
      const place = { draft, mistakeId: step.entry.mistakeId, roundId };
      void actions.savePlace?.(place).catch(() => null);
    }
  };
}

/** A day's block (`dayBlock`) is over only once its finish is acknowledged: it completes Today's row. */
export function useMistakePractice({
  actions,
  dayBlock,
  batch,
}: {
  actions: MistakePracticeActions;
  dayBlock: boolean;
  batch: PracticeBatch;
}) {
  const [state, dispatch] = useReducer(practiceReducer, batch, createPracticeState);
  const { steps, roundId } = state;
  const practiceRetry = state.verdicts.length > state.index;
  const step = steps[state.index];
  const clock = useQuestionClock();
  const disputes = useSpokenDisputes();
  const staleRef = useRef(false);

  // Each answer counts the run's earlier takes, so a dispute still on its way lands first.
  const recording = usePracticeRecording({
    answerIds: state.answerIds,
    dispatch,
    elapsedMs: clock.durationMs,
    index: state.index,
    onStale: () => void refresh(),
    record: actions.record && afterDisputes(disputes, actions.record),
    roundId,
    step,
  });

  const attempt = useRef<Attempt | null>(null);
  const helped = useRef(Boolean(step?.entry.draft?.shown));

  const savePlace = practicePlace(actions, step, roundId);

  function replaceBatch(next: PracticeBatch) {
    attempt.current = null;
    helped.current = false;
    staleRef.current = false;
    recording.reset();
    clock.restart();
    dispatch({ ...next, type: "loaded" });
  }

  const refresh = usePracticeRefresh({ actions, dispatch, replaceBatch, staleRef, state });

  usePracticeFinish({ actions, dayBlock, dispatch, disputes, replaceBatch, state });

  const send = async ({ answer, durationMs }: SentPracticeAnswer) => {
    if (!step) {
      return;
    }

    if (staleRef.current) {
      await refresh();
      return;
    }

    const sent = practiceAttempt(attempt.current, state.index, answer);
    attempt.current = sent;
    await disputes.settled();

    const feedback = await actions
      .answer(
        toPracticeAnswer({
          answer,
          attemptId: sent.id,
          durationMs,
          roundId,
          runAnswerIds: state.answerIds,
          ...(practiceRetry && { practiceRetry: true }),
          ...(helped.current && { usedHelp: true }),
          step,
        }),
      )
      .catch(() => null);

    if (feedback === "stale") {
      await refresh();
      return;
    }

    if (!feedback) {
      dispatch({ type: "answerFailed" });
      return;
    }

    attempt.current = null;
    dispatch({ feedback, type: "answered" });
  };

  const check = (answer: PracticeAnswer, sender: AnswerSender) => {
    const elapsedMs = clock.durationMs();

    const sent = {
      answer,
      durationMs: getSentDurationMs({
        answer,
        failed: state.phase.kind === "answerFailed" ? state.phase : null,
        measuredMs: elapsedMs,
      }),
      sender,
    };

    dispatch({ ...sent, type: "check" });
    void send(sent);
  };

  const dispute = () => {
    const { phase } = state;
    const request = actions.spokenTakes?.dispute;

    if (phase.kind !== "feedback" || !phase.dispute || !request) {
      return;
    }

    const { index } = state;
    const { takeId } = phase.dispute;

    disputes.send({
      dispute: phase.dispute,
      request,
      update: (changed) => dispatch({ dispute: changed, index, takeId, type: "disputeChanged" }),
    });
  };

  return {
    again: usePracticeAgain({ actions, replaceBatch }),
    check: (answer: PracticeAnswer) => check(answer, "check"),
    dispute,
    end: () => dispatch({ type: "end" }),
    hintShown: () => {
      helped.current = true;
    },
    next: () => {
      savePlace(null);
      helped.current = false;
      recording.reset();
      clock.restart();
      dispatch({ type: "next" });
    },
    notSure: () => check(NOT_SURE, "notSure"),
    practiceRetry,
    record: recording.record,
    recordIssue: recording.recordIssue,

    retry: () => {
      if (state.phase.kind === "answerFailed") {
        dispatch({ type: "retry" });

        if (staleRef.current || !recording.retry()) {
          void send(state.phase);
        }
      }
    },
    savePlace,
    select: (answer: PracticeAnswer | null) => {
      recording.reset();
      dispatch({ answer, type: "select" });
    },
    spokenTakes: actions.spokenTakes,
    start: () => {
      clock.restart();
      dispatch({ type: "start" });

      if (step) {
        const input = { mistakeId: step.entry.mistakeId, roundId };
        void actions.acknowledgeIdeas(input).catch(() => null);
      }
    },
    state,
    step,
    steps,
  };
}
