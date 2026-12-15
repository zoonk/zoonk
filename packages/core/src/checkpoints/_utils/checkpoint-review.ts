import { type Attempt } from "@zoonk/db";
import {
  type SessionItem,
  gradeSessionAnswer,
  readRecordedAnswer,
} from "../../sessions/_utils/session-items";
import { type BlockPayload, getBlockItemIds, getBlockOrder } from "../../sessions/block-payload";
import { type CheckpointReviewAnswer } from "../../sessions/completion-contract";
import { type QuestionAnswer } from "../../sessions/contract";

type ReviewAttempt = Pick<Attempt, "answer" | "id" | "isCorrect" | "itemId">;

function hasAnswer(item: SessionItem, answer: QuestionAnswer): boolean {
  switch (item.format) {
    case "multipleChoice": {
      const count = item.content.options.length;

      return "selectedIndex" in answer
        ? answer.selectedIndex < count
        : "selectedIndexes" in answer &&
            answer.selectedIndexes.length > 0 &&
            answer.selectedIndexes.every((index) => index < count);
    }
    case "trueFalse":
      return "isTrue" in answer;
    case "numeric":
      return "number" in answer;
    case "typed":
      return "text" in answer && answer.text.trim().length > 0;
    case "matchPairs":
      return "matches" in answer;
    case "order":
      return "order" in answer;
    default:
      return false;
  }
}

export function getCheckpointReview({
  attempts,
  blockId,
  items,
  payload,
}: {
  attempts: readonly ReviewAttempt[];
  blockId: string;
  items: readonly SessionItem[];
  payload: BlockPayload;
}): CheckpointReviewAnswer[] {
  const recorded = new Map(attempts.map((attempt) => [attempt.id, attempt]));

  const linked = new Map(
    payload.checkpointAnswers.map(({ attemptId, itemId }) => [itemId, attemptId]),
  );

  const questions = new Map(items.map((item) => [item.id, item]));

  return [...new Set(getBlockItemIds(payload))].flatMap((itemId) => {
    const attemptId = linked.get(itemId);
    const item = questions.get(itemId);
    const attempt = attemptId && recorded.get(attemptId);

    if (!item || !attempt || attempt.itemId !== itemId) {
      return [];
    }

    const answer = readRecordedAnswer(attempt.answer);

    const graded = gradeSessionAnswer({
      answer: answer ?? { dontKnow: true },
      blockId,
      item,
      ...getBlockOrder(payload),
    });

    return [
      {
        correctAnswer: graded.correctAnswer,
        explanation: graded.explanation,
        ...(graded.formattedAnswer && { formattedAnswer: graded.formattedAnswer }),
        ...(answer && hasAnswer(item, answer) && { givenAnswer: answer }),
        isCorrect: attempt.isCorrect,
        itemId,
        workedSteps: graded.workedSteps,
      },
    ];
  });
}
