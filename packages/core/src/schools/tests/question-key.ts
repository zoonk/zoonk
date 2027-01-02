import { type ParsedItemContent } from "../../library/items/item-content";
import { type GivenQuestion } from "../work/assignment-content";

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

/** Where the right choice now is in the copy a school gave. Null when that copy never offered it. */
function findRight(question: GivenQuestion, key: Key): number | null {
  if (question.format === "trueFalse" && "isTrue" in key) {
    return key.isTrue ? 0 : 1;
  }

  if (question.format !== "multipleChoice" || !("text" in key)) {
    return null;
  }

  const place = question.content.options.findIndex(({ text }) => text === key.text);
  return place === -1 ? null : place;
}

/** What a corrected key changes in a copy of its question. Null when it says so already, or was corrected before. */
export function findKeyChange(question: GivenQuestion, key: Key): { right: number | null } | null {
  const right = findRight(question, key);
  const given = readKey(question);
  const isSame = right !== null && given !== null && findRight(question, given) === right;
  return question.everyoneGetsPoints || isSame ? null : { right };
}
