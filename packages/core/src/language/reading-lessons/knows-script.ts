import "server-only";
import { type Goal, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { usesNonLatinScript } from "@zoonk/utils/languages";
import { hasNewScript } from "@zoonk/utils/reading-lessons";
import { getStoredScript } from "@zoonk/utils/reading-script";
import { getMeasuredSkillScore } from "../levels/skill-level-rules";
import {
  type ReadingScripts,
  loadReadingScripts,
  readsStoredScript,
} from "../reading-script/_utils/reader-script";

const READS_SCRIPT_SCORE = 1;

export const READING_LESSONS_DETAIL = "alphabetIntro";

/**
 * Whether the learner reads the language in a script other than Latin, as its lessons are stored.
 */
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
 * A level test shows its passages without their sounds, so one read at A2 or above says they read
 * the script, whichever goal in the language it was for. Their reading score doesn't: lessons raise
 * it with the sounds under every line, and it starts from what they said they can talk about. A
 * language read in two scripts may have been tested in the other one.
 */
async function testShowedReading({ language, userId }: { language: string; userId: string }) {
  if (getStoredScript(language)) {
    return false;
  }

  const goals = await db.query.goals.findMany({
    columns: { details: true },
    where: { kind: "language", targetLanguage: language, userId },
  });

  return goals.some(
    ({ details }) =>
      isJsonObject(details) &&
      (getMeasuredSkillScore(details, "reading") ?? 0) >= READS_SCRIPT_SCORE,
  );
}

/**
 * Whether the learner reads the language as its lessons are written, so their plan has no reading
 * lessons: the script isn't new to them, they said they read it, or a level test showed it.
 */
export async function knowsScript({
  goal,
  userId,
}: {
  goal: ScriptGoal;
  userId: string;
}): Promise<boolean> {
  const { targetLanguage } = goal;
  const scripts = await loadReadingScripts(userId);

  if (!targetLanguage || !meetsNewScript({ goal, scripts })) {
    return true;
  }

  return (
    (isJsonObject(goal.details) && goal.details[READING_LESSONS_DETAIL] === "skipped") ||
    testShowedReading({ language: targetLanguage, userId })
  );
}
