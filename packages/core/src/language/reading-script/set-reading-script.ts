import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import {
  type ReadingScript,
  getStoredScript,
  isReadingScriptOf,
} from "@zoonk/utils/reading-script";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { type GoalDraft } from "../../goals/goal-contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getAlphabetIdentityKey } from "../../library/language/alphabet/alphabet-identity";
import { oweStartedDaySettlements } from "../../sessions/_utils/owe-started-day-settlements";
import { getSession } from "../../users/get-session";
import { type LearnerReadingScript, type ReadingScriptInput } from "./reading-script-contract";

export type SetReadingScriptResult =
  | { readingScript: LearnerReadingScript; status: "saved" }
  | { status: "notOffered" }
  | { status: "unauthorized" };

/**
 * A reader of another script has no alphabet to learn, so the day's alphabet blocks leave it, on
 * every goal in the language, a country's (`sr-ME`) included. The goal records no skip: switching
 * back offers the alphabet again.
 */
async function releaseAlphabetBlocks(
  tx: TransactionClient,
  { language, userId }: { language: string; userId: string },
): Promise<void> {
  const blocks = await tx.$queryRaw<{ id: string; sessionId: string }[]>`
    SELECT block.id, block.session_id AS "sessionId" FROM study_session_blocks AS block
    JOIN study_sessions AS session ON session.id = block.session_id
    JOIN library_lessons AS lesson ON lesson.id = block.lesson_id
    JOIN goals AS goal ON goal.id = session.goal_id
    WHERE block.status = 'pending' AND session.user_id = ${userId}::uuid
      AND lesson.identity_key = ${getAlphabetIdentityKey(language)}
      AND (goal.target_language = ${language} OR goal.target_language LIKE ${`${language}-%`})
    ORDER BY block.id FOR UPDATE OF block
  `;

  if (blocks.length === 0) {
    return;
  }

  await tx.studySessionBlock.updateMany({
    data: { status: "skipped" },
    where: { id: { in: blocks.map((block) => block.id) }, status: "pending" },
  });

  await oweStartedDaySettlements(tx, blocks);
}

/** One script per language, whichever country's goal (`sr-ME`) saves it. */
async function saveReadingScript(
  tx: TransactionClient,
  {
    language: sentLanguage,
    readingScript,
    userId,
  }: { language: string; readingScript: ReadingScript; userId: string },
): Promise<void> {
  const language = getBaseLanguage(sentLanguage);

  await tx.learnerLanguage.upsert({
    create: { language, readingScript, userId },
    update: { readingScript },
    where: { userId_language: { language, userId } },
  });

  if (readingScript !== getStoredScript(language)) {
    await releaseAlphabetBlocks(tx, { language, userId });
  }
}

/** A goal that names a script saves it as the learner's; one that names none changes nothing. */
export async function saveDraftReadingScript(
  tx: TransactionClient,
  {
    draft: { kind, readingScript, targetLanguage },
    userId,
  }: { draft: Pick<GoalDraft, "kind" | "readingScript" | "targetLanguage">; userId: string },
): Promise<void> {
  if (kind === "language" && targetLanguage && readingScript) {
    await saveReadingScript(tx, { language: targetLanguage, readingScript, userId });
  }
}

/** Sending the saved script again changes nothing and answers the same; a first choice is always saved. */
export async function setReadingScript({
  input,
  language: sentLanguage,
}: {
  input: ReadingScriptInput;
  language: string;
}): Promise<SetReadingScriptResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const language = getBaseLanguage(sentLanguage);
  const { readingScript } = input;

  if (!isReadingScriptOf(language, readingScript)) {
    return { status: "notOffered" };
  }

  const userId = session.user.id;

  const changed = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const saved = await tx.learnerLanguage.findUnique({
      select: { readingScript: true },
      where: { userId_language: { language, userId } },
    });

    // A first explicit choice is saved even when it's the default, so a guest's choice merged in
    // later never replaces it.
    if (saved?.readingScript === readingScript) {
      return unchanged(false);
    }

    await saveReadingScript(tx, { language, readingScript, userId });
    return true;
  });

  if (changed) {
    revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);
  }

  return { readingScript: { language, readingScript }, status: "saved" };
}
