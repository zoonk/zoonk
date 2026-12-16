import {
  type SourceToLookUp,
  canLookUpSource,
  getSourceLookupToken,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { startOnce, waitForRun } from "../_shared/run-token";
import { sourceLookupWorkflow } from "./source-lookup-workflow";
import { planSharedSourceSearchStep } from "./steps/plan-research-step";
import { readGuidelineLookupToRunStep, readSourceLookupStep } from "./steps/source-lookup-steps";

async function toLookupToRun({
  isPrivate,
  source,
}: {
  isPrivate: boolean;
  source: SourceToLookUp;
}): Promise<SourceToLookUp | null> {
  if (source.kind === "guideline") {
    return readGuidelineLookupToRunStep({ isPrivate, source });
  }

  if (!isPrivate) {
    return source;
  }

  const { officialDomains, queries, searchTerms } = await planSharedSourceSearchStep({
    analytics: { contentScope: "personal" },
    country: source.issuer,
    language: source.language,
    name: source.name,
    topic: "regulation",
  });

  return { ...source, officialDomains, queries, searchTerms };
}

/**
 * Callers naming the same document at the same time share one lookup. `isPrivate` is for content
 * built for one learner's own goal, whose naming comes from their words.
 */
export async function lookUpSource({
  isPrivate,
  source: named,
}: {
  isPrivate: boolean;
  source: SourceToLookUp;
}): Promise<string | null> {
  if (!canLookUpSource(named)) {
    return null;
  }

  const known = await readSourceLookupStep(named);

  if (known) {
    return known.sourceId;
  }

  const source = await toLookupToRun({ isPrivate, source: named });

  if (!source || !canLookUpSource(source)) {
    return null;
  }

  await waitForRun(
    await startOnce(sourceLookupWorkflow, [{ source }], getSourceLookupToken(source)),
  );

  const looked = await readSourceLookupStep(source);
  return looked?.sourceId ?? null;
}
