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

type NumericItem = Extract<ReturnType<typeof toBankQuestion>, { format: "numeric" }>;

export function gradeNumber({ answer, item }: { answer: QuestionAnswer; item: NumericItem }) {
  return gradeMathAnswer({
    answer: "number" in answer ? answer.number : null,
    item,
    version: withWrittenNumbers({ ...item.content, language: item.language }),
  });
}

function gradeByCode(question: GivenQuestion, answer: QuestionAnswer) {
  const item = toBankQuestion(question);

  switch (item.format) {
    case "matchPairs":
      return gradeOrderedMatch({ answer, item, order: savedPlaces(item.content.pairs) });
    case "multipleChoice":
    case "trueFalse":
      return gradeChoiceAnswer({
        answer: choiceAnswerSchema.safeParse(answer).data ?? { dontKnow: true },
        item,
      });
    case "numeric":
      return gradeNumber({ answer, item });
    case "order":
      return gradeArrangedOrder({ answer, item, order: savedPlaces(item.content.steps) });
    case "typed":
      return {
        isCorrect: "text" in answer && matchesAcceptedAnswer({ item, text: answer.text }),
        snapshot: { answer: null },
      };
    case "essay":
    case "spoken":
      return { isCorrect: false, snapshot: { answer: null } };
    default:
      throw new Error("Unknown question format.");
  }
}

function isBlank(answer: QuestionAnswer | null): boolean {
  return answer === null || ("text" in answer && answer.text.trim() === "");
}

function getVerdict({
  answer,
  format,
  hasNoKey = false,
  isCorrect,
}: {
  answer: QuestionAnswer | null;
  format: GivenQuestion["format"];
  hasNoKey?: boolean;
  isCorrect: boolean;
}): QuestionVerdict {
  if (hasNoKey || answer === null || isBlank(answer)) {
    return "notAnAnswer";
  }

  if (isCorrect) {
    return "right";
  }

  return "text" in answer && ["essay", "spoken", "typed"].includes(format) ? "waiting" : "wrong";
}

/**
 * By code alone. Words no listed answer matches wait for the teacher; they're never wrong. `picked` is the
 * answer as it reads, null for the student's own words.
 */
export function gradeQuestion({
  answer,
  question,
}: {
  answer: QuestionAnswer | null;
  question: GivenQuestion;
}): { picked: string | null; verdict: QuestionVerdict } {
  const { isCorrect, snapshot } = gradeByCode(question, answer ?? { dontKnow: true });

  return {
    picked: answer && "text" in answer ? null : snapshot.answer,
    verdict: getVerdict({
      answer,
      format: question.format,
      hasNoKey: question.hasNoKey,
      isCorrect,
    }),
  };
}

/** How an answer and the right one read, in the question's own words. `why` is the key's reason. No right one when nobody knows the key. */
export function readAnswerPair({
  answer,
  question,
}: {
  answer: QuestionAnswer | null;
  question: GivenQuestion;
}): { right: string | null; steps: string[]; why: string | null; yours: string | null } {
  const written = answer && "text" in answer ? answer.text : null;
  const { snapshot, ...graded } = gradeByCode(question, answer ?? { dontKnow: true });
  const yours = written ?? snapshot.answer ?? null;

  if (question.hasNoKey) {
    return { right: null, steps: [], why: null, yours };
  }

  if (question.format === "typed") {
    return { right: question.content.acceptedAnswers[0] ?? null, steps: [], why: null, yours };
  }

  return "correctAnswer" in snapshot
    ? {
        right: snapshot.correctAnswer ?? null,
        steps: "workedSteps" in graded ? graded.workedSteps : [],
        why: ("explanation" in graded ? graded.explanation : snapshot.explanation) ?? null,
        yours,
      }
    : { right: null, steps: [], why: null, yours };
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
