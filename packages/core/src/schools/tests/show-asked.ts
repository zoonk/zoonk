import { type GivenQuestion } from "../work/assignment-content";
import { readAnswerPair } from "../work/grade-question";
import { showQuestion } from "../work/show-question";
import { tallyQuestion } from "./tally-test";

/** A question as whoever makes a test reads it, before anyone answered. */
export function showAsked(question: GivenQuestion) {
  const choices = tallyQuestion(question, []).choices.map(({ isRight, text }, place) => ({
    isRight,
    picture: question.heard?.answers[place]?.picture ?? null,
    text,
  }));

  const {
    context,
    image,
    question: text,
    visual,
  } = showQuestion({ choices: choices.map((_, place) => place), question });

  return {
    choices,
    isHeard: question.heard !== undefined,
    support: { context, image, visual },
    text,
  };
}

/** One of the bank's, to read before it's given: what it can be answered with, or the one right answer of a question with nothing to pick. */
export function showWithAnswer(question: GivenQuestion) {
  const { choices, ...shown } = showAsked(question);
  const { right } = readAnswerPair({ answer: null, question });

  return {
    ...shown,
    /** What a child who doesn't read yet hears. */
    audioUrl: question.heard?.questionUrl ?? null,
    choices: choices.length > 0 ? choices : [{ isRight: true, picture: null, text: right }],
    itemId: question.itemId ?? "",
    language: question.language,
  };
}
