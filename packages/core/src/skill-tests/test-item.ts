import { type BankItem } from "../learner/_utils/choice-items";
import { gradeMathAnswer, toMathQuestionView } from "../learner/_utils/math-items";
import { checkedVersion } from "../library/items/item-math";
import {
  type SessionItem,
  gradeSessionAnswer,
  parseSessionItem,
  toSessionQuestion,
} from "../sessions/_utils/session-items";
import { type QuestionAnswer } from "../sessions/contract";
import { acceptsTestAnswer } from "./typed-answer";

type MathItem = Extract<SessionItem, { format: "numeric" }>;

/** A blind solver checked these numbers, so a test never draws new ones. */
function asWritten({ content, language }: MathItem) {
  return checkedVersion({ ...content, language });
}

/** One question of a sitting, as it's shown and graded there: the same order on every device. */
export function readTestItem({ row, sittingId }: { row: BankItem; sittingId: string }) {
  const item = parseSessionItem(row);

  if (!item) {
    return null;
  }

  const shown = toSessionQuestion({ blockId: sittingId, choiceOrder: "shuffled", item });

  const view =
    item.format === "numeric"
      ? { ...shown, ...toMathQuestionView({ item, version: asWritten(item) }) }
      : shown;

  return { item, sittingId, view };
}

type TestItem = NonNullable<ReturnType<typeof readTestItem>>;

/** Whether an answer has the shape its question takes, so a mismatch is refused, never marked wrong. */
export function fitsQuestion({ item, view }: TestItem, answer: QuestionAnswer): boolean {
  if ("dontKnow" in answer) {
    return true;
  }

  switch (item.format) {
    case "matchPairs":
      return "matches" in answer;
    case "numeric":
      return "number" in answer;
    case "order":
      return "order" in answer;
    case "typed":
      return "text" in answer;
    case "trueFalse":
      return "isTrue" in answer;
    case "multipleChoice":
      return (
        "selectedIndexes" in answer ||
        ("selectedIndex" in answer && answer.selectedIndex < (view.options?.length ?? 0))
      );
    default:
      return item satisfies never;
  }
}

export function gradeTestItem({ item, sittingId }: TestItem, answer: QuestionAnswer): boolean {
  if ("dontKnow" in answer) {
    return false;
  }

  if (item.format === "typed") {
    return (
      "text" in answer &&
      acceptsTestAnswer({
        acceptedAnswers: item.content.acceptedAnswers,
        answer: answer.text,
        language: item.language,
      })
    );
  }

  if (item.format === "numeric") {
    return gradeMathAnswer({
      answer: "number" in answer ? answer.number : null,
      item,
      version: asWritten(item),
    }).isCorrect;
  }

  return gradeSessionAnswer({ answer, blockId: sittingId, choiceOrder: "shuffled", item })
    .isCorrect;
}
