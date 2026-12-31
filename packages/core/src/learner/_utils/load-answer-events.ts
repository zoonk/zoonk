import "server-only";
import { type Filter, type TransactionClient, db, desc, jsonAt } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { ANSWERED_IN_PLACE } from "../../mistakes/practice-answer";
import { type ClaimEvent } from "./skill-claims";

const MAX_ANSWERS = 2000;

/** The learner's latest answers to questions asked outside a lesson, oldest first. */
export async function loadBankAnswers({
  skillIds,
  tx = db,
  userId,
  where,
}: {
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
  where: Filter<"attempts">;
}) {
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
        ANSWERED_IN_PLACE,
        where,
      ],
      fromLesson: false,
      itemId: { isNotNull: true },
      skillId: { in: [...skillIds] },
      userId,
    },
    with: { item: { columns: { content: true, format: true } } },
  });

  return answers.toReversed();
}

export async function loadAnswerEvents(input: {
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<ClaimEvent[]> {
  const answers = await loadBankAnswers({ ...input, where: { mockExamId: { isNull: true } } });

  return answers.flatMap((answer): ClaimEvent[] =>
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
