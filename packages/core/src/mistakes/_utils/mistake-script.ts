import { type Goal } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getGoalContentLanguage } from "../../language/reading-script/_utils/learner-script";

/** Formats whose answer is what the learner typed, not text the screen showed them or a transcript. */
const OWN_WORDS_FORMATS: ReadonlySet<unknown> = new Set([
  "essay",
  "spokenAnswer",
  "typed",
  "typedAnswer",
]);

/**
 * A mistake's `answer` the learner typed, and a correction's quote of the learner's words. What a
 * recording heard isn't theirs to spell, so it reads in their script.
 */
export function mistakeLearnerText(
  key: string,
  holder: Readonly<Record<string, unknown>>,
): boolean {
  return (
    (key === "wrong" && typeof holder.right === "string") ||
    (key === "text" && OWN_WORDS_FORMATS.has(holder.kind)) ||
    (key === "answer" && OWN_WORDS_FORMATS.has(holder.format))
  );
}

/** The language a mistake's lesson teaches, else the language of the goal its notebook is for. */
export function getMistakeLanguage({
  goal,
  snapshot,
}: {
  goal: Pick<Goal, "kind" | "targetLanguage"> | null;
  snapshot: unknown;
}): string | null {
  const replay = isJsonObject(snapshot) ? snapshot.replay : null;
  const lesson = isJsonObject(replay) && isJsonObject(replay.lesson) ? replay.lesson : null;
  const language = lesson?.targetLanguage;

  return typeof language === "string" ? language : getGoalContentLanguage(goal);
}
