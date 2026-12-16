import {
  type SourceToLookUp,
  canLookUpSource,
  getSourceLookupToken,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { startOnce, waitForRun } from "../_shared/run-token";
import { sourceLookupWorkflow } from "./source-lookup-workflow";
import { readLookupToRunStep, readSourceLookupStep } from "./steps/source-lookup-steps";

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

  const source = await readLookupToRunStep({ isPrivate, source: named });

  if (!source) {
    return null;
  }

  const known = await readSourceLookupStep(source);

  if (known) {
    return known.sourceId;
  }

  await waitForRun(
    await startOnce(sourceLookupWorkflow, [{ isPrivate, source }], getSourceLookupToken(source)),
  );

  const looked = await readSourceLookupStep(source);
  return looked?.sourceId ?? null;
}
