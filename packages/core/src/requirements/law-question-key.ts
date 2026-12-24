import { type MissingFact } from "./applies-to";

/** Names a question, so one nobody could answer isn't asked again. */
export function getLawQuestionKey(asked: MissingFact): string {
  if (asked.kind === "company") {
    return `company:${asked.fact}`;
  }

  return asked.kind === "people" ? `people:${asked.at}` : asked.kind;
}
