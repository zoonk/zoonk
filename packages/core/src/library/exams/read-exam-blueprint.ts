import "server-only";
import { prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { getCachedBlueprintRow, getCachedLearnerBlueprintRow } from "./_utils/cached-blueprint-row";

/** Internal GET callers must already have resolved an owned goal; public reads use `getExamBlueprint` for visibility. */
export async function readExamBlueprint(blueprintId: string) {
  "use cache: private";

  cacheTag(getExamBlueprintCacheTag(blueprintId));

  const version = await prisma.examBlueprint.findUnique({
    select: { updatedAt: true },
    where: { id: blueprintId },
  });

  return version
    ? getCachedBlueprintRow({ blueprintId, version: version.updatedAt.getTime() })
    : null;
}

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
    prisma.examBlueprint.findUnique({ select: { updatedAt: true }, where: { id: blueprintId } }),
    prisma.examBlueprintWords.findUnique({
      select: { updatedAt: true },
      where: { blueprintLanguage: { examBlueprintId: blueprintId, language: code } },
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
