import "server-only";
import { asc, db, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getAnswerAttemptId } from "../../../learner/_utils/answer-once";
import { type SpokenAnswerGrade, spokenAnswerGradeSchema } from "../spoken-answer-contract";

/** A linked guest's saved grade owns the original recording id even after its owner changes. */
export async function getLessonRecordingId({
  lessonRecordingKey,
  stepId,
  userId,
}: {
  lessonRecordingKey: string;
  stepId: string;
  userId: string;
}): Promise<string> {
  const derivedId = getAnswerAttemptId({
    key: lessonRecordingKey,
    questionId: `lesson-recording:${stepId}`,
    userId,
  });

  const savedGrades = await db.query.modelGrades.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      OR: [
        { id: derivedId },
        { RAW: (row) => jsonAt(row.result, ["lessonRecordingKey"]).eq(lessonRecordingKey) },
      ],
      questionId: stepId,
      userId,
    },
  });

  return savedGrades.find(({ id }) => id === derivedId)?.id ?? savedGrades[0]?.id ?? derivedId;
}

/** Grades saved before takes could be disputed have no `disputeId`. */
export async function readCurrentLessonGrade({
  grade,
  userId,
}: {
  grade: unknown;
  userId: string;
}): Promise<SpokenAnswerGrade> {
  const saved = spokenAnswerGradeSchema.parse(
    isJsonObject(grade) ? { disputeId: null, ...grade } : grade,
  );

  if (!saved.disputeId) {
    return saved;
  }

  const take = await db.query.spokenTakes.findFirst({
    columns: { id: true },
    where: { disputedAt: { isNull: true }, id: saved.disputeId, surface: "lesson", userId },
  });

  return { ...saved, disputeId: take?.id ?? null };
}
