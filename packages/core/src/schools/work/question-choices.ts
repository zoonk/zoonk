import { type ParsedItemContent } from "../../library/items/item-content";

/** A true or false question's choices, for a card or a sheet that names them by letter. */
export const TRUE_FALSE = [true, false] as const;

/** How many things a question puts in an order of its own: options, steps, or a match's right side. */
export function countChoices(question: ParsedItemContent): number {
  switch (question.format) {
    case "matchPairs":
      return question.content.pairs.length;
    case "multipleChoice":
      return question.content.options.length;
    case "order":
      return question.content.steps.length;
    case "trueFalse":
      return TRUE_FALSE.length;
    case "essay":
    case "numeric":
    case "spoken":
    case "typed":
      return 0;
    default:
      throw new Error("Unknown question format.");
  }
}
