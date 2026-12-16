import {
  type SourceRequest,
  type SourceToLookUp,
} from "@zoonk/core/library/sources/source-lookup-identity";
import {
  findStoredSource,
  isAcceptedSource,
  readGuidelineLookupToRun,
  readSourceLookup,
  readStaleGuidelineEdition,
  recordSourceLookup,
} from "@zoonk/core/library/sources/source-lookups";
import {
  type ReplacedSource,
  replaceEditionWithNotice,
} from "@zoonk/core/library/sources/write-source-notice";

export async function readSourceLookupStep(
  source: SourceRequest,
): Promise<{ sourceId: string | null } | null> {
  "use step";
  return readSourceLookup(source);
}

export async function readGuidelineLookupToRunStep(input: {
  isPrivate: boolean;
  source: SourceToLookUp;
}): Promise<SourceToLookUp | null> {
  "use step";
  return readGuidelineLookupToRun(input);
}

export async function readStaleGuidelineEditionStep(
  source: SourceRequest,
): Promise<ReplacedSource | null> {
  "use step";
  return readStaleGuidelineEdition(source);
}

export async function recordSourceLookupStep(input: {
  source: SourceToLookUp;
  sourceId: string | null;
}): Promise<void> {
  "use step";
  await recordSourceLookup(input);
}

export async function findStoredSourceStep(input: {
  replaces?: ReplacedSource;
  source: SourceRequest;
}): Promise<string | null> {
  "use step";
  return findStoredSource(input);
}

export async function acceptSourceStep(input: {
  replaces?: ReplacedSource;
  source: SourceRequest;
  sourceId: string;
}): Promise<boolean> {
  "use step";
  return isAcceptedSource(input);
}

export async function replaceSourceEditionStep(
  input: Parameters<typeof replaceEditionWithNotice>[0],
) {
  "use step";
  return replaceEditionWithNotice(input);
}
