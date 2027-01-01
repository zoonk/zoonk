import "server-only";
import { type Goal } from "@zoonk/db";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { readReadingScripts } from "../../../learner/facts/reading-scripts";
import { getLearnerSession } from "../../../users/get-session";
import { inDefaultScript } from "../in-default-script";
import { type Reader, inReaderScript } from "./in-reader-script";
import { getReaderScript, loadReadingScripts } from "./reader-script";

/** The language a goal's content is written in, which converts for its learner. */
export function getGoalContentLanguage(
  goal: Pick<Goal, "kind" | "targetLanguage"> | null,
): string | null {
  return goal?.kind === "language" ? goal.targetLanguage : null;
}

/**
 * A read's result as its learner reads it (`inReaderScript`). GET paths read the learner's script
 * through the cached fact; a write's response passes `fresh` to read it as saved.
 */
export async function inLearnerScript<T>(
  value: T,
  {
    fresh = false,
    language,
    learnerText,
    userId,
  }: Pick<Reader, "language" | "learnerText"> & { fresh?: boolean; userId: string },
): Promise<T> {
  if (!language || getReadingScripts(language).length === 0) {
    return value;
  }

  const scripts = await (fresh ? loadReadingScripts(userId) : readReadingScripts(userId));
  const script = getReaderScript({ language, scripts });

  return inReaderScript(value, { language, learnerText, script });
}

export async function inSessionReadingScript<T>(value: T, language: string | null): Promise<T> {
  if (!language || getReadingScripts(language).length === 0) {
    return value;
  }

  const session = await getLearnerSession();

  return session
    ? inLearnerScript(value, { language, userId: session.user.id })
    : inDefaultScript(value, language);
}
