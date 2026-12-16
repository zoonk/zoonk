import "server-only";
import { runAnswerGrade } from "../../../learner/_utils/run-answer-grade";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerGrade,
  recordingGradeSchema,
} from "../spoken-answer-contract";
import { type RecordingRefusal, gradeSpokenRecording } from "./grade-spoken-recording";

export async function gradeCachedRecording({
  attemptId,
  ...input
}: Parameters<typeof gradeSpokenRecording>[0] & { attemptId: string }): Promise<
  | {
      charged: boolean;
      grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">;
      status: "graded";
    }
  | ({ charged: boolean } & Extract<
      GradeSpokenAnswerResult,
      { status: "missedStart" | "noSpeech" }
    >)
  | RecordingRefusal["refusal"]
> {
  const graded = await runAnswerGrade({
    attemptId,
    cacheWithoutModelClaim: true,
    grade: async () => {
      const result = await gradeSpokenRecording(input);
      return "refusal" in result ? result : { result };
    },
    questionId: input.step.id,
    userId: input.userId,
  });

  if (graded.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  if (graded.status !== "ready") {
    return graded;
  }

  const charged = !graded.replayed;

  if (graded.result.status === "missedStart") {
    return { charged, status: "missedStart" };
  }

  // A cached null grade also represents silence.
  if (graded.result.status === "noSpeech" || graded.result.grade === null) {
    return { charged, status: "noSpeech" };
  }

  return { charged, grade: recordingGradeSchema.parse(graded.result.grade), status: "graded" };
}
