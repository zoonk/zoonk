import {
  type SourceToLookUp,
  canLookUpSource,
  getSourceLookupToken,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { startOnce, waitForRun } from "../_shared/run-token";
import { sourceLookupWorkflow } from "./source-lookup-workflow";
import { readSourceLookupStep } from "./steps/source-lookup-steps";

/** Callers naming the same document at the same time share one lookup. */
export async function lookUpSource(source: SourceToLookUp): Promise<string | null> {
  if (!canLookUpSource(source)) {
    return null;
  }

  const known = await readSourceLookupStep(source);

  if (known) {
    return known.sourceId;
  }

  await waitForRun(
    await startOnce(sourceLookupWorkflow, [{ source }], getSourceLookupToken(source)),
  );

  const looked = await readSourceLookupStep(source);
  return looked?.sourceId ?? null;
}
