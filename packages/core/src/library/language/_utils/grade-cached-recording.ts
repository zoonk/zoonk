import "server-only";
import { runAnswerGrade } from "../../../learner/_utils/run-answer-grade";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerGrade,
  recordingGradeSchema,
} from "../spoken-answer-contract";
import { gradeSpokenRecording } from "./grade-spoken-recording";

export async function gradeCachedRecording({
  attemptId,
  ...input
}: Parameters<typeof gradeSpokenRecording>[0] & { attemptId: string }): Promise<
  | { grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">; status: "graded" }
  | Extract<GradeSpokenAnswerResult, { status: "missedStart" | "noSpeech" | "slowDown" }>
> {
  const graded = await runAnswerGrade({
    attemptId,
    cacheWithoutModelClaim: true,
    grade: () => gradeSpokenRecording(input),
    questionId: input.step.id,
    userId: input.userId,
  });

  if (graded.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  if (graded.result.status === "missedStart") {
    return { status: "missedStart" };
  }

  // A cached null grade also represents silence.
  if (graded.result.status === "noSpeech" || graded.result.grade === null) {
    return { status: "noSpeech" };
  }

  return { grade: recordingGradeSchema.parse(graded.result.grade), status: "graded" };
}
