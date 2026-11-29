import "server-only";
import { DbNull, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type ClaimEvent } from "./skill-claims";

const MAX_ANSWERS = 2000;

export async function loadAnswerEvents({
  skillIds,
  tx = prisma,
  userId,
}: {
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<ClaimEvent[]> {
  const answers = await tx.attempt.findMany({
    orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
    select: {
      answer: true,
      answeredAt: true,
      isCorrect: true,
      isPlacement: true,
      item: { select: { content: true, format: true } },
      itemId: true,
      localDate: true,
      skillId: true,
      studySessionId: true,
    },
    take: MAX_ANSWERS,
    where: {
      AND: [
        { answer: { equals: DbNull, path: ["placementPending"] } },
        { answer: { equals: DbNull, path: ["courseSearch"] } },
        NOT_MISTAKE_PRACTICE,
        { mockExamId: null },
      ],
      fromLesson: false,
      itemId: { not: null },
      skillId: { in: [...skillIds] },
      userId,
    },
  });

  return answers
    .toReversed()
    .flatMap((answer): ClaimEvent[] =>
      answer.skillId
        ? [
            {
              at: answer.answeredAt,
              content: answer.item?.content,
              format: answer.item?.format ?? "multipleChoice",
              isCorrect: answer.isCorrect,
              itemId: answer.itemId,
              kind: answer.studySessionId && !answer.isPlacement ? "practice" : "test",
              localDate: answer.localDate,
              recheck: isJsonObject(answer.answer) && answer.answer.placementRecheck === true,
              skillId: answer.skillId,
            },
          ]
        : [],
    );
}
