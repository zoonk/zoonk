import "server-only";
import { type Attempt, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type GradeSpokenAnswerResult,
  recordingGradeSchema,
} from "../../library/language/spoken-answer-contract";
import { finishPracticeAnswer, readPracticeFeedback } from "./practice-feedback";

export type RecordingInput = Parameters<typeof finishPracticeAnswer>[0]["input"] & {
  timeZone: string;
};

export async function replaySpokenPractice({
  attempt,
  input,
  mistakeId,
}: {
  attempt: Attempt;
  input: RecordingInput;
  mistakeId: string;
}): Promise<GradeSpokenAnswerResult | null> {
  const feedback = readPracticeFeedback(attempt);

  if (!feedback) {
    return null;
  }

  const cached = await prisma.orm.public.ModelGrade.where({ id: attempt.id }).first();

  const grade = recordingGradeSchema.safeParse(
    isJsonObject(cached?.result) ? cached.result.grade : null,
  );

  if (!grade.success) {
    return null;
  }

  const practice = await finishPracticeAnswer({
    attempt,
    feedback,
    input,
    mistakeId,
    replayed: true,
  });

  return {
    grade: { ...grade.data, attemptId: attempt.id, disputeId: null, practice },
    status: "graded",
  };
}
