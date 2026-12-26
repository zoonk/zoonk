import { type ParsedItemContent } from "../../library/items/item-content";

/** What a question says is right, for the two kinds whose key is one choice. */
export type Key = { isTrue: boolean } | { text: string };

export function readKey(question: ParsedItemContent): Key | null {
  if (question.format === "trueFalse") {
    return { isTrue: question.content.isTrue };
  }

  const text =
    question.format === "multipleChoice" &&
    question.content.options.find(({ isCorrect }) => isCorrect)?.text;

  return text ? { text } : null;
}

export function isSameKey(a: Key | null, b: Key | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
