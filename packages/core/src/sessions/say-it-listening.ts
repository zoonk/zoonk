import "server-only";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { toCheckResult } from "../lesson-player/_utils/check-results";
import { type LessonStepCheckResult } from "../lesson-player/contract";
import { gradeStepAnswer } from "../lesson-player/grade-step-answer";
import { recordSessionAttempt } from "./_utils/record-session-attempt";
import { findSayIt, toSayItAnswer, trackSayIt } from "./_utils/say-it-answer";
import { type SayItListeningInput } from "./say-it-contract";

export type SayItListeningResult =
  | { result: LessonStepCheckResult; status: "ready" }
  | { status: "alreadyAnswered" | "blockNotActive" | "invalidItem" | "notFound" | "unauthorized" };

/** The say-it's listening screen, checked in code: it claims no help and is the say-it's one answer. */
export async function answerSayItListening({
  blockId,
  input,
  sessionId,
}: {
  blockId: string;
  input: SayItListeningInput;
  sessionId: string;
}): Promise<SayItListeningResult> {
  const found = await findSayIt({
    blockId,
    sessionId,
    stepId: input.stepId,
    timeZone: input.timeZone,
  });

  if (found.status !== "ready") {
    return found;
  }

  if (found.block.status !== "active") {
    return { status: "blockNotActive" };
  }

  const { lesson, userId } = found;

  const verdict = gradeStepAnswer({
    answer: input.answer,
    language: lesson.language,
    step: lesson.step,
  });

  if (!verdict) {
    return { status: "invalidItem" };
  }

  const recorded = await recordSessionAttempt({
    blockId,
    input: toSayItAnswer({
      answer: { ...input.answer, sayItListening: input.reason },
      attemptId: getAnswerAttemptId({
        key: input.attemptId,
        questionId: `say-it-listening:${blockId}`,
        userId,
      }),
      found,
      graded: {
        answerText: verdict.answerText,
        durationMs: input.durationMs,
        explanation: null,
        isCorrect: verdict.isCorrect,
      },
    }),
  });

  if (recorded.status === "alreadyAnswered" || recorded.status === "blockNotActive") {
    return { status: recorded.status };
  }

  if (recorded.status !== "ready") {
    return { status: "notFound" };
  }

  const { attempt, mistake } = recorded.recorded;

  if (recorded.created) {
    trackSayIt({
      charged: false,
      fallback: input.reason,
      found,
      isCorrect: attempt.isCorrect,
      mode: "listening",
    });
  }

  return {
    result: toCheckResult({
      savedMistake: mistake !== null,
      verdict: {
        answerText: verdict.answerText,
        checked: true,
        correctAnswer: attempt.isCorrect ? null : verdict.correctAnswer,
        corrections: [],
        expected: verdict.expected,
        feedback: verdict.feedback,
        isCorrect: attempt.isCorrect,
        keyPoints: null,
        score: null,
        spelling: null,
      },
    }),
    status: "ready",
  };
}
