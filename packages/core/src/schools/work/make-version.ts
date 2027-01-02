import { choiceIndexes } from "../../sessions/_utils/choice-order";
import { getShownOrder } from "../../sessions/_utils/shown-order";
import { type GivenQuestion, type GivenVersion } from "./assignment-content";
import { countChoices } from "./question-choices";

function orderChoices(question: GivenQuestion, seed: string): number[] {
  const count = countChoices(question);
  const written = Array.from({ length: count }, (_, index) => index);

  switch (question.format) {
    case "matchPairs":
    case "order":
      return getShownOrder({ count, seed });
    case "multipleChoice":
      return question.content.quoted || question.content.fixedOrder
        ? written
        : choiceIndexes({ items: question.content.options, language: question.language, seed });
    case "essay":
    case "numeric":
    case "spoken":
    case "trueFalse":
    case "typed":
      return written;
    default:
      return written;
  }
}

/** Questions about one passage stay together, in the order they follow it. */
function groupBySet(questions: readonly GivenQuestion[]): GivenQuestion[][] {
  const groups = Map.groupBy(questions, (question) => question.set?.id ?? question.id);
  return [...groups.values()];
}

/**
 * Lays out one version. It's saved with the questions and never worked out again, so a printed
 * sheet, a card and a screen read the same letters however long ago they were made. Version A asks
 * the questions as the teacher put them; the others move them too.
 */
export function makeVersion({
  assignmentId,
  letter,
  questions,
}: {
  assignmentId: string;
  letter: string;
  questions: readonly GivenQuestion[];
}): GivenVersion {
  const seed = `given:${assignmentId}:${letter}`;
  const groups = groupBySet(questions);

  const asked =
    letter === "A"
      ? questions
      : getShownOrder({ count: groups.length, seed }).flatMap((index) => groups[index] ?? []);

  return asked.map((question) => ({
    choices: orderChoices(question, `${seed}:${question.id}`),
    questionId: question.id,
  }));
}
