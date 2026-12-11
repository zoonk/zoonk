import {
  type SourceToLookUp,
  canLookUpSource,
  getSourceLookupToken,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { startOnce, waitForRun } from "../_shared/run-token";
import { sourceLookupWorkflow } from "./source-lookup-workflow";
import { readSourceLookupStep } from "./steps/source-lookup-steps";

/**
 * The stored text of a law or a guideline's current edition, looked up once for every lesson,
 * practice set and check naming it at the same time. Null when it can't be named well enough to
 * look up, or nothing acceptable was found.
 */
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
