import "server-only";
import { and, jsonAt, or, prisma } from "@zoonk/db";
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

  const savedGrades = await prisma.orm.public.ModelGrade.where((row, tools) =>
    and(
      or(
        row.id.eq(derivedId),
        jsonAt(tools, row.result, ["lessonRecordingKey"]).eq(lessonRecordingKey),
      ),
      row.questionId.eq(stepId),
      row.userId.eq(userId),
    ),
  )
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .select("id")
    .all();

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

  const take = await prisma.orm.public.SpokenTake.where({
    disputedAt: null,
    id: saved.disputeId,
    surface: "lesson",
    userId,
  })
    .select("id")
    .first();

  return { ...saved, disputeId: take?.id ?? null };
}
