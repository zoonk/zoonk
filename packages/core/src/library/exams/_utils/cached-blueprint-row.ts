import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../../cache/tags";
import { loadLearnerBlueprint } from "../words/learner-exam";

export async function getCachedLearnerBlueprintRow({
  blueprintId,
  language,
}: {
  blueprintId: string;
  language: string;
  version: number;
  wordsVersion: number;
}) {
  "use cache";
  cacheLife("catalog");

  cacheTag(getExamBlueprintCacheTag(blueprintId));

  return loadLearnerBlueprint({ examBlueprintId: blueprintId, language });
}
