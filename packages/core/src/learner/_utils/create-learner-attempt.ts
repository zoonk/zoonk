import {
  type Attempt,
  type BuddyGlasses,
  type Mistake,
  type MistakeCause,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type LearnerAnswer } from "../record-learner-answer";
import { getLearnerLocalTime } from "./local-time";

/** Callers must resolve merged skills before supplying the answer. */
export function createLearnerAttempt({
  answeredAt,
  input,
  transaction = prisma,
}: {
  answeredAt: Date;
  input: LearnerAnswer;
  transaction?: TransactionClient;
}) {
  const answer = Object.fromEntries(
    Object.entries(input.answer).filter(([key]) => key !== "earnedGlasses"),
  );

  return transaction.attempt.create({
    data: {
      ...(input.attemptId && { id: input.attemptId }),
      answer,
      answeredAt,
      durationMs: input.graded.durationMs,
      evidence: input.evidence ?? null,
      focusTestId: input.focusTestId ?? null,
      fromLesson: Boolean(input.stepId) || input.practiceQuestion?.kind === "lesson",
      isCorrect: input.graded.isCorrect,
      isPlacement: input.isPlacement ?? false,
      itemId: input.itemId ?? null,
      mockExamId: input.mockExamId ?? null,
      score: input.graded.score ?? null,
      skillId: input.skillId ?? null,
      stepId: input.stepId ?? null,
      studySessionId: input.studySessionId ?? null,
      targetLanguage: input.targetLanguage ?? null,
      userId: input.userId,
      ...getLearnerLocalTime({ date: answeredAt, timeZone: input.timeZone }),
    },
  });
}

export function writeAttemptAttribution({
  attempt,
  cause,
  fixedMistakeIds,
  glasses,
  notebookMistake,
  replayed,
  transaction,
}: {
  attempt: Attempt;
  cause: MistakeCause | null;
  fixedMistakeIds: string[];
  glasses: BuddyGlasses | null;
  notebookMistake?: Pick<Mistake, "id" | "attemptId">;
  replayed: boolean;
  transaction: TransactionClient;
}): Promise<Attempt> | Attempt {
  const exactReplay = attempt.evidence === "independent" && replayed;
  const answer = isJsonObject(attempt.answer) ? attempt.answer : {};

  const mockMistakeId =
    attempt.mockExamId && notebookMistake?.attemptId !== attempt.id
      ? notebookMistake?.id
      : undefined;

  const mockReplay = Boolean(attempt.mockExamId && replayed);

  const recorded = {
    ...(glasses && { earnedGlasses: glasses }),
    ...(fixedMistakeIds.length > 0 || "fixedMistakeIds" in answer ? { fixedMistakeIds } : {}),
    ...(mockMistakeId ? { mockMistakeId } : {}),
    ...(mockReplay ? { mockReplay } : {}),
  };

  const hasRecorded = Object.keys(recorded).length > 0;

  if (!cause && !exactReplay && !hasRecorded) {
    return attempt;
  }

  return transaction.attempt.update({
    data: {
      ...(hasRecorded ? { answer: { ...answer, ...recorded } } : {}),
      cause,
      ...(exactReplay ? { evidence: "replay" } : {}),
    },
    where: { id: attempt.id },
  });
}
