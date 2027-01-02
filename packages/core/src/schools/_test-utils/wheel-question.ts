import { randomUUID } from "node:crypto";
import { type GivenQuestion } from "../work/assignment-content";

export const CHOICES = ["a cart", "a kite", "a drum", "a bell"];

/** Its answers with this one right: four, or the first few. */
export function toOptions(right: number, count = CHOICES.length) {
  return CHOICES.slice(0, count).map((text, index) => ({
    isCorrect: index === right,
    misconception: null,
    reason: "It has wheels.",
    text,
  }));
}

export function toWheelContent({
  count,
  fixedOrder = false,
  right,
}: {
  count?: number;
  fixedOrder?: boolean;
  right: number;
}) {
  return {
    context: null,
    fixedOrder,
    image: null,
    options: toOptions(right, count),
    question: "Which one rolls?",
    select: 1,
    visual: null,
  };
}

/** The same with three answers, as a class is given it. */
export function wheelQuestion({
  fixedOrder,
  right = 0,
  skillId,
}: {
  fixedOrder?: boolean;
  right?: number;
  skillId: string | null;
}): GivenQuestion {
  return {
    citation: null,
    content: toWheelContent({ count: 3, fixedOrder, right }),
    format: "multipleChoice",
    id: randomUUID(),
    itemId: null,
    language: "en",
    picture: null,
    points: 1,
    set: null,
    skillId,
  };
}

/** Where the right answer of one of these is, before anybody's own order. */
export function findRight(questions: readonly GivenQuestion[], questionId: string): number {
  const question = questions.find(({ id }) => id === questionId);

  return question?.format === "multipleChoice"
    ? question.content.options.findIndex(({ isCorrect }) => isCorrect)
    : -1;
}
