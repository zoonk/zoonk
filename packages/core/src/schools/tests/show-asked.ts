import { type GivenQuestion } from "../work/assignment-content";
import { showQuestion } from "../work/show-question";
import { tallyQuestion } from "./tally-test";

/** A question as whoever makes a test reads it, before anyone answered. */
export function showAsked(question: GivenQuestion) {
  const { choices } = tallyQuestion(question, []);

  const {
    context,
    image,
    question: text,
    visual,
  } = showQuestion({ choices: choices.map((_, place) => place), question });

  return { choices, support: { context, image, visual }, text };
}
