import "server-only";
import { type TransactionClient, and, jsonAt, prisma } from "@zoonk/db";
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
  const answers = await tx.orm.public.Attempt.where({ fromLesson: false, mockExamId: null, userId })
    .where(NOT_MISTAKE_PRACTICE)
    .where((attempt, tools) =>
      and(
        jsonAt(tools, attempt.answer, ["courseSearch"]).isNull(),
        attempt.itemId.isNotNull(),
        attempt.skillId.in([...skillIds]),
      ),
    )
    .orderBy([(attempt) => attempt.answeredAt.desc(), (attempt) => attempt.id.desc()])
    .limit(MAX_ANSWERS)
    .select(
      "answer",
      "answeredAt",
      "isCorrect",
      "isPlacement",
      "itemId",
      "localDate",
      "skillId",
      "studySessionId",
    )
    .include("item", (items) => items.select("content", "format"))
    .all();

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
