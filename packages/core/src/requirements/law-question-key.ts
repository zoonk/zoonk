import { type MissingFact } from "./applies-to";

export function getLawQuestionKey(asked: MissingFact): string {
  if (asked.kind === "city") {
    return `city:${asked.city}`;
  }

  if (asked.kind === "count") {
    return `count:${asked.of}`;
  }

  if (asked.kind === "does") {
    return `does:${asked.activity}`;
  }

  return asked.kind === "is" ? `is:${asked.fact}` : asked.kind;
}
