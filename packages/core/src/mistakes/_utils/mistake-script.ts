import { type Goal } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type LearnerText } from "../../language/reading-script/_utils/in-reader-script";
import { getGoalContentLanguage } from "../../language/reading-script/_utils/learner-script";

/** Formats whose answer is what the learner typed or said, not text the screen showed them. */
const OWN_WORDS_FORMATS: ReadonlySet<unknown> = new Set([
  "essay",
  "spoken",
  "spokenAnswer",
  "typed",
  "typedAnswer",
]);

/** A mistake's `answer` the learner typed or said, and a recording's transcript. */
export const mistakeLearnerText: LearnerText = (key, holder) =>
  key === "transcript" ||
  (key === "text" && OWN_WORDS_FORMATS.has(holder.kind)) ||
  (key === "answer" && OWN_WORDS_FORMATS.has(holder.format));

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
