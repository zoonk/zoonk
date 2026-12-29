import "server-only";
import { type Goal, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getBaseLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { hasNewScript } from "@zoonk/utils/reading-lessons";
import { getStoredScript } from "@zoonk/utils/reading-script";
import {
  type ReadingScripts,
  loadReadingScripts,
  readsStoredScript,
} from "../reading-script/_utils/reader-script";

const READS_SCRIPT_SCORE = 1;

export const ALPHABET_INTRO_DETAIL = "alphabetIntro";

/** Whether the learner reads the language in a script other than Latin, as its lessons are stored. */
export function readsNonLatinScript({
  language,
  scripts,
}: {
  language: string;
  scripts: ReadingScripts;
}): boolean {
  return usesNonLatinScript(language) && readsStoredScript({ language, scripts });
}

type ScriptGoal = Pick<Goal, "details" | "language" | "targetLanguage">;

/**
 * Whether the goal's lessons are written in signs its learner may have to learn: a learner reading
 * Serbian in Latin has no Cyrillic to learn.
 */
export function meetsNewScript({
  goal: { language, targetLanguage },
  scripts,
}: {
  goal: ScriptGoal;
  scripts: ReadingScripts;
}): boolean {
  return (
    targetLanguage !== null &&
    hasNewScript({ readerLanguage: language, targetLanguage }) &&
    readsStoredScript({ language: targetLanguage, scripts })
  );
}

/**
 * A reading score says the learner reads the script, unless they ever chose a script for a
 * language read in two: their score may have been earned reading the other one.
 */
async function scoredReading({
  language,
  scripts,
  userId,
}: {
  language: string;
  scripts: ReadingScripts;
  userId: string;
}) {
  if (getStoredScript(language) && scripts[getBaseLanguage(language)]) {
    return false;
  }

  const reading = await db.query.languageSkillLevels.findFirst({
    columns: { score: true },
    where: { language, skill: "reading", userId },
  });

  return (reading?.score ?? 0) >= READS_SCRIPT_SCORE;
}

/**
 * Whether the learner reads the language as its lessons are written, so their plan has no reading
 * lessons: the script isn't new to them, they said they read it, or their level test showed it. GET
 * paths pass `scripts` from their cached fact; writes read them fresh.
 */
export async function knowsScript({
  goal,
  scripts: known,
  userId,
}: {
  goal: ScriptGoal;
  scripts?: ReadingScripts;
  userId: string;
}): Promise<boolean> {
  const { targetLanguage } = goal;
  const scripts = known ?? (await loadReadingScripts(userId));

  if (!targetLanguage || !meetsNewScript({ goal, scripts })) {
    return true;
  }

  return (
    (isJsonObject(goal.details) && goal.details[ALPHABET_INTRO_DETAIL] === "skipped") ||
    scoredReading({ language: targetLanguage, scripts, userId })
  );
}
