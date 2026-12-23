import { readSavedLessonMap } from "../../../library/lessons/lesson-map";

export type LessonIdea = {
  /** What it covers, told before the lesson without its answer. */
  about: string | null;
  label: string;
  text: string;
};

/** What the lesson teaches, in the order its map shows it. */
export function readIdeas(summary: unknown): LessonIdea[] {
  return (readSavedLessonMap(summary)?.ideas ?? []).map(({ about, label, text }) => ({
    about: about ?? null,
    label: label ?? "",
    text,
  }));
}
