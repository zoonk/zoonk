import "server-only";
import { type TransactionClient, db, desc, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type ClaimEvent } from "./skill-claims";

const MAX_ANSWERS = 2000;

export async function loadAnswerEvents({
  skillIds,
  tx = db,
  userId,
}: {
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<ClaimEvent[]> {
  const answers = await tx.query.attempts.findMany({
    columns: {
      answer: true,
      answeredAt: true,
      isCorrect: true,
      isPlacement: true,
      itemId: true,
      localDate: true,
      skillId: true,
      studySessionId: true,
    },
    limit: MAX_ANSWERS,
    orderBy: (row) => [desc(row.answeredAt), desc(row.id)],
    where: {
      AND: [
        { RAW: (row) => jsonAt(row.answer, ["courseSearch"]).isNull() },
        NOT_MISTAKE_PRACTICE,
        { mockExamId: { isNull: true } },
      ],
      fromLesson: false,
      itemId: { isNotNull: true },
      skillId: { in: [...skillIds] },
      userId,
    },
    with: { item: { columns: { content: true, format: true } } },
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
