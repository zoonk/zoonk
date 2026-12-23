import { type LessonScreenSuggestion } from "../../lesson-questions/contract";

/** What someone typed, or which of the buddy's suggestions they tapped. */
export type AskedFor =
  | { kind: "answer"; words: string }
  | { kind: "buddy"; suggestion: LessonScreenSuggestion };

/** What someone gets back on a screen or a practice question, written once and reused for everyone. */
export type SavedAnswer = {
  asked: AskedFor;
  /** The team wrote it, so it stays when the screen's words change. */
  isOwn: boolean;
  text: string;
};

/** Names an answer by where people get it, since its row is another one in each new version. */
export function toAnswerKey(placeId: string, asked: AskedFor): string {
  return [placeId, asked.kind, asked.kind === "buddy" ? asked.suggestion : asked.words].join("|");
}
