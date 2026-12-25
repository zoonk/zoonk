import "server-only";
import { type Goal, db } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { getCachedLearnerBlueprintRow } from "./_utils/cached-blueprint-row";

/**
 * The same row for everything a learner reads: its text is in `language`, the goal's. Internal GET
 * callers must already have resolved an owned goal.
 */
export async function readLearnerExamBlueprint({
  blueprintId,
  language,
}: {
  blueprintId: string;
  language: string;
}) {
  "use cache: private";

  cacheTag(getExamBlueprintCacheTag(blueprintId));

  const code = getBaseLanguage(language);

  const [version, words] = await Promise.all([
    db.query.examBlueprints.findFirst({ columns: { updatedAt: true }, where: { id: blueprintId } }),
    db.query.examBlueprintWords.findFirst({
      columns: { updatedAt: true },
      where: { examBlueprintId: blueprintId, language: code },
    }),
  ]);

  return version
    ? getCachedLearnerBlueprintRow({
        blueprintId,
        language: code,
        version: version.updatedAt.getTime(),
        wordsVersion: words?.updatedAt.getTime() ?? 0,
      })
    : null;
}

/** Uncached, so only the id and the language, never the whole goal, reach the cached read's key. */
export async function readGoalBlueprint({
  examBlueprintId,
  language,
}: Pick<Goal, "examBlueprintId" | "language">) {
  return examBlueprintId
    ? readLearnerExamBlueprint({ blueprintId: examBlueprintId, language })
    : null;
}
