import { gradeChoiceAnswer } from "../../learner/_utils/choice-items";
import { gradeMathAnswer } from "../../learner/_utils/math-items";
import { matchesAcceptedAnswer } from "../../learner/_utils/typed-items";
import { choiceAnswerSchema } from "../../learner/contract";
import { withWrittenNumbers } from "../../library/items/item-math";
import { gradeOrderedMatch } from "../../sessions/_utils/match-items";
import { gradeArrangedOrder } from "../../sessions/_utils/order-items";
import { type GivenQuestion } from "./assignment-content";
import { type QuestionAnswer } from "./question-answer";

/** `waiting` is for the teacher: code can't say. `notAnAnswer` is one left blank. */
export type QuestionVerdict = "notAnAnswer" | "right" | "waiting" | "wrong";

function savedPlaces(entries: readonly unknown[]): number[] {
  return entries.map((_, index) => index);
}

/** The bank's own shape, which every shared grader reads. */
export function toBankQuestion<Question extends GivenQuestion>(question: Question) {
  return { ...question, image: question.picture, skillId: question.skillId ?? "" };
}

function isRight(question: GivenQuestion, answer: QuestionAnswer): boolean {
  const item = toBankQuestion(question);

  switch (item.format) {
    case "matchPairs":
      return gradeOrderedMatch({ answer, item, order: savedPlaces(item.content.pairs) }).isCorrect;
    case "multipleChoice":
    case "trueFalse": {
      const choice = choiceAnswerSchema.safeParse(answer).data;
      return choice !== undefined && gradeChoiceAnswer({ answer: choice, item }).isCorrect;
    }
    case "numeric":
      return gradeMathAnswer({
        answer: "number" in answer ? answer.number : null,
        item,
        version: withWrittenNumbers({ ...item.content, language: item.language }),
      }).isCorrect;
    case "order":
      return gradeArrangedOrder({ answer, item, order: savedPlaces(item.content.steps) }).isCorrect;
    case "typed":
      return "text" in answer && matchesAcceptedAnswer({ item, text: answer.text });
    case "essay":
    case "spoken":
      return false;
    default:
      throw new Error("Unknown question format.");
  }
}

function isBlank(answer: QuestionAnswer | null): boolean {
  return answer === null || ("text" in answer && answer.text.trim() === "");
}

/** By code alone. Words no listed answer matches wait for the teacher; they're never wrong. */
export function gradeQuestion({
  answer,
  question,
}: {
  answer: QuestionAnswer | null;
  question: GivenQuestion;
}): QuestionVerdict {
  if (answer === null || isBlank(answer)) {
    return "notAnAnswer";
  }

  if (isRight(question, answer)) {
    return "right";
  }

  return "text" in answer && ["essay", "spoken", "typed"].includes(question.format)
    ? "waiting"
    : "wrong";
}

/** Null while the teacher hasn't said. */
export function getQuestionPoints({
  question,
  verdict,
}: {
  question: GivenQuestion;
  verdict: QuestionVerdict;
}): number | null {
  if (question.everyoneGetsPoints || verdict === "right") {
    return question.points;
  }

  return verdict === "waiting" ? null : 0;
}
