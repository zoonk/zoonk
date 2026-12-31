import { getAnswerChapterKey } from "../../problems/answer-chapter";

/** What the job's lessons go under, one chapter for each language they're written in. */
export function getOpeningChapterKey(openingId: string): string {
  return getAnswerChapterKey({ id: openingId, kind: "opening", language: "" });
}
