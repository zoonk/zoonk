"use client";

import { useEffect, useEffectEvent, useReducer, useRef } from "react";
import { type AnswerSender, getSentDurationMs } from "../../mistakes/drill/drill-types";
import {
  type StudyAnswerOutcome,
  type StudyBlockDetail,
  type StudyFinishOutcome,
  type StudyQuestionAnswer,
} from "../session-types";
import {
  type SayItSlot,
  type SentAnswer,
  countSlots,
  createQuestionBlockState,
  getQuestionAt,
  questionBlockReducer,
} from "./question-block-state";

const FAILED = { status: "failed" } as const;

export type QuestionBlockActions = {
  answer: (input: {
    answer: StudyQuestionAnswer;
    durationMs: number;
    itemId: string;
  }) => Promise<StudyAnswerOutcome>;
  finish: () => Promise<StudyFinishOutcome>;
  refresh: () => void;
  /**
   * An exam goal's "Not today": takes today's unanswered Focus test questions out of the session and
   * shows what the session asks next. Resolves to whether it was saved.
   */
  skipTestQuestions?: () => Promise<boolean>;
};

export function useQuestionBlock({
  actions,
  detail,
  sayIt = null,
}: {
  actions: QuestionBlockActions;
  detail: StudyBlockDetail;
  /** The say-it's place among the questions, when this run plays it. */
  sayIt?: SayItSlot | null;
}) {
  const total = countSlots(detail, sayIt);

  const [state, dispatch] = useReducer(questionBlockReducer(total), detail, (initial) =>
    createQuestionBlockState(initial, sayIt),
  );

  const shownAt = useRef(0);
  const question = getQuestionAt({ index: state.index, questions: detail.questions, sayIt });
  const sayingIt = sayIt?.index === state.index && state.phase.kind === "answering";

  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const finish = useEffectEvent(async () => {
    const outcome = await actions.finish().catch(() => FAILED);

    if (outcome.status === "finished") {
      dispatch({ moment: outcome.moment, type: "finished" });
      return;
    }

    dispatch({ type: "finishFailed" });
  });

  useEffect(() => {
    if (state.phase.kind === "finishing") {
      void finish();
    }
  }, [state.phase.kind]);

  const send = async ({ answer, durationMs, sender }: SentAnswer) => {
    if (!question || (state.phase.kind !== "answering" && state.phase.kind !== "answerFailed")) {
      return;
    }

    dispatch({ answer, durationMs, sender, type: "check" });

    const outcome = await actions
      .answer({ answer, durationMs, itemId: question.itemId })
      .catch(() => FAILED);

    if (outcome.status === "answered") {
      dispatch({ answer, feedback: outcome.feedback, itemId: question.itemId, type: "answered" });
      return;
    }

    if (outcome.status === "alreadyAnswered") {
      dispatch({ type: "alreadyAnswered" });
      return;
    }

    if (outcome.status === "blockNotActive") {
      actions.refresh();
      return;
    }

    dispatch({ type: "answerFailed" });
  };

  const submit = (
    answer: StudyQuestionAnswer,
    { sender = "check" }: { sender?: AnswerSender } = {},
  ) =>
    send({
      answer,
      durationMs: getSentDurationMs({
        answer,
        failed: state.phase.kind === "answerFailed" ? state.phase : null,
        measuredMs: Math.round(performance.now() - shownAt.current),
      }),
      sender,
    });

  return {
    next: () => {
      shownAt.current = performance.now();
      dispatch({ type: "next" });
    },
    question,
    refresh: actions.refresh,
    retry: () => {
      if (state.phase.kind === "answerFailed") {
        void send(state.phase);
      }
    },
    retryFinish: () => dispatch({ type: "finish" }),
    /** Ends the say-it's slot with its answer and goes on. */
    saidIt: ({ isCorrect }: { isCorrect: boolean }) => {
      shownAt.current = performance.now();
      dispatch({ isCorrect, type: "saidIt" });
    },
    sayingIt,
    skipTestQuestions: actions.skipTestQuestions,
    state,
    submit,
    total,
  };
}
