import "server-only";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { type ReadingScript, isReadingScriptOf } from "@zoonk/utils/reading-script";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { type GoalDraft } from "../../goals/goal-contract";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { type LearnerReadingScript, type ReadingScriptInput } from "./reading-script-contract";

export type SetReadingScriptResult =
  | { readingScript: LearnerReadingScript; status: "saved" }
  | { status: "notOffered" }
  | { status: "unauthorized" };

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

  await tx
    .insert(tables.learnerLanguages)
    .values({ language, readingScript, userId })
    .onConflictDoUpdate({
      set: { readingScript },
      target: [tables.learnerLanguages.userId, tables.learnerLanguages.language],
    });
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

/** Reading lessons teach the stored script, so they come and go with the one the learner reads. */
async function refreshReadingPlans({ language, userId }: { language: string; userId: string }) {
  const goals = await db.query.goals.findMany({
    columns: { id: true, targetLanguage: true },
    where: { kind: "language", status: "active", userId },
  });

  await Promise.all(
    goals.flatMap((goal) =>
      goal.targetLanguage && getBaseLanguage(goal.targetLanguage) === language
        ? [refreshGoalPath({ goalId: goal.id, keepsOpenUndo: true, onConflict: "yield" })]
        : [],
    ),
  );
}

/** Sending the saved script again changes nothing and answers the same; a first choice is always saved. */
export async function setReadingScript({
  input,
  language: sentLanguage,
}: {
  input: ReadingScriptInput;
  language: string;
}): Promise<SetReadingScriptResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const language = getBaseLanguage(sentLanguage);
  const { readingScript } = input;

  if (!isReadingScriptOf(language, readingScript)) {
    return { status: "notOffered" };
  }

  const { userId } = learner;

  const changed = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const saved = await tx.query.learnerLanguages.findFirst({
      columns: { readingScript: true },
      where: { language, userId },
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
    await refreshReadingPlans({ language, userId });
    revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);
  }

  return { readingScript: { language, readingScript }, status: "saved" };
}
