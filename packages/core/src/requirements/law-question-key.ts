import { type MissingFact } from "./applies-to";

export function getLawQuestionKey(asked: MissingFact): string {
  if (asked.kind === "company") {
    return `company:${asked.fact}`;
  }

  return asked.kind === "people" ? `people:${asked.at}` : asked.kind;
}
