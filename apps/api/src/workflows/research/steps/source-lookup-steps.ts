import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { generateSourceChangeNotice } from "@zoonk/ai/tasks/research/source-change-notice";
import { replaceSourceEdition } from "@zoonk/core/library/sources/replace-source-edition";
import {
  type SourceRequest,
  type SourceToLookUp,
} from "@zoonk/core/library/sources/source-lookup-identity";
import {
  findStoredSource,
  isAcceptedSource,
  readSourceEdition,
  readSourceLookup,
  readStaleGuidelineEdition,
  recordSourceLookup,
} from "@zoonk/core/library/sources/source-lookups";
import { type ReplacedEdition } from "@zoonk/core/library/sources/stored-research-sources";
import { type ResearchAnalytics } from "../_utils/research-analytics";

export type ReplacedSource = { edition: ReplacedEdition; sourceId: string };

export async function readSourceLookupStep(
  source: SourceRequest,
): Promise<{ sourceId: string | null } | null> {
  "use step";
  return readSourceLookup(source);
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

/**
 * Writes the notice for the newer edition in the guideline's language, then replaces the stored
 * edition with it in one write. Returns the edition that replaced it, another run's when that run
 * replaced it first.
 */
export async function replaceSourceEditionStep({
  analytics,
  replaced,
  source,
  sourceId,
}: {
  analytics: ResearchAnalytics;
  replaced: ReplacedSource;
  source: SourceRequest;
  sourceId: string;
}): Promise<string> {
  "use step";

  const edition = await readSourceEdition(sourceId);

  if (!edition) {
    return replaced.sourceId;
  }

  const { data, provenance } = await generateSourceChangeNotice({
    analytics,
    changes: `A newer edition, "${edition.title}", replaced "${replaced.edition.title}".`,
    language: source.language,
    serviceTier: chooseServiceTier({ wait: "later" }),
    source: edition.title,
  });

  const result = await replaceSourceEdition({
    notice: { language: source.language, message: data.message, provenance },
    previousSourceId: replaced.sourceId,
    sourceId,
  });

  return result.sourceId;
}
