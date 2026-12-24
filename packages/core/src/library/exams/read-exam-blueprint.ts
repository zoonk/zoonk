import "server-only";
import { param, preparedRead, prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { getCachedLearnerBlueprintRow } from "./_utils/cached-blueprint-row";

const readExamWordsVersion = preparedRead(
  { blueprintId: param.uuid, language: param.language },
  (values) =>
    prisma.orm.public.ExamBlueprintWords.where({
      examBlueprintId: values.blueprintId,
      language: values.language,
    })
      .select("updatedAt")
      .prepared.first(),
);

const readExamVersion = preparedRead({ blueprintId: param.uuid }, (values) =>
  prisma.orm.public.ExamBlueprint.where({ id: values.blueprintId })
    .select("updatedAt")
    .prepared.first(),
);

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
    readExamVersion({ blueprintId }),
    readExamWordsVersion({ blueprintId, language: code }),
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
