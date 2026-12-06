import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type SpokenAnswerGrade, spokenAnswerGradeSchema } from "../spoken-answer-contract";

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

  const take = await prisma.spokenTake.findFirst({
    select: { id: true },
    where: { disputedAt: null, id: saved.disputeId, surface: "lesson", userId },
  });

  return { ...saved, disputeId: take?.id ?? null };
}
