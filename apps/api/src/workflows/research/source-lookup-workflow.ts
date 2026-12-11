import { type FoundSourceDocument } from "@zoonk/ai/tasks/research/find-official-sources";
import {
  type SourceToLookUp,
  getLookupTopic,
  isOfficialSite,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { getWorkflowMetadata } from "workflow";
import { type ResearchAnalytics } from "./_utils/research-analytics";
import { findSourcesStep } from "./steps/find-sources-step";
import {
  type ReplacedSource,
  acceptSourceStep,
  findStoredSourceStep,
  readSourceLookupStep,
  readStaleGuidelineEditionStep,
  recordSourceLookupStep,
  replaceSourceEditionStep,
} from "./steps/source-lookup-steps";
import { storeSource } from "./steps/store-sources-step";

/** Some official sites refuse downloads, so a document has up to 3 addresses of the same text. */
const MAX_ADDRESSES = 3;

/** A guideline is published by a body, not a country. */

type Lookup = { analytics: ResearchAnalytics; replaces?: ReplacedSource; source: SourceToLookUp };

function listOfficialAddresses({
  documents,
  source,
}: {
  documents: readonly FoundSourceDocument[];
  source: SourceToLookUp;
}): FoundSourceDocument[] {
  return documents
    .filter(
      (document) =>
        document.kind === "official" &&
        isOfficialSite({ domains: source.officialDomains, url: document.url }),
    )
    .slice(0, MAX_ADDRESSES);
}

async function storeText({
  analytics,
  document,
  replaces,
  source,
}: Lookup & { document: FoundSourceDocument }): Promise<string | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A text that won't download is skipped for the next official address.
  const [stored] = await Promise.allSettled([
    storeSource({
      analytics,
      // Learners see a law's title in citations, and a page's own can be just "L9784". A guideline
      // keeps its document's title, which the finder ends with its edition.
      document: source.kind === "law" ? { ...document, title: source.name } : document,
      language: source.language,
      officialDomains: [...source.officialDomains],
      topic: getLookupTopic(source.kind),
    }),
  ]);

  if (stored.status === "rejected" || stored.value.sourceId === replaces?.sourceId) {
    return null;
  }

  const accepted = await acceptSourceStep({ replaces, source, sourceId: stored.value.sourceId });
  return accepted ? stored.value.sourceId : null;
}

/** In order, until one downloads from an official site and its judge accepts it. */
function storeFirstText({
  addresses,
  ...lookup
}: Lookup & { addresses: readonly FoundSourceDocument[] }): Promise<string | null> {
  return addresses.reduce<Promise<string | null>>(
    async (previous, document) => (await previous) ?? storeText({ ...lookup, document }),
    Promise.resolve(null),
  );
}

function toSearchPlan(source: SourceToLookUp) {
  return {
    country: source.kind === "law" ? source.issuer : ANY_COUNTRY,
    language: source.language,
    name: source.kind === "law" ? source.name : `${source.issuer}: ${source.name}`,
    officialDomains: [...source.officialDomains],
    product: null,
    queries: [...source.queries],
    searchTerms: [...source.searchTerms],
  };
}

async function findSource(lookup: Lookup): Promise<string | null> {
  const { analytics, replaces, source } = lookup;
  const stored = await findStoredSourceStep({ replaces, source });

  if (stored || source.queries.length === 0) {
    return stored;
  }

  const found = await findSourcesStep({
    analytics,
    plan: toSearchPlan(source),
    topic: getLookupTopic(source.kind),
  });

  return storeFirstText({
    ...lookup,
    addresses: listOfficialAddresses({ documents: found.documents, source }),
  });
}

/**
 * A guideline found before is searched again for a newer edition, which replaces it everywhere; the
 * stored edition stays when none is found. A lookup by another name that replaced it first decides
 * which edition both record.
 */
async function findNewerEdition({
  analytics,
  replaces,
  source,
}: Lookup & { replaces: ReplacedSource }): Promise<string> {
  const newer = await findSource({ analytics, replaces, source });

  if (!newer) {
    return replaces.sourceId;
  }

  return replaceSourceEditionStep({ analytics, replaced: replaces, source, sourceId: newer });
}

/**
 * Finds a law's official text or a guideline's current edition once for every lesson and practice
 * set naming it. A search that fails after its retries is recorded as finding nothing new, so
 * lessons go on with what was found before, or without the text, until it's looked up again.
 */
export async function sourceLookupWorkflow({ source }: { source: SourceToLookUp }): Promise<void> {
  "use workflow";

  if (await readSourceLookupStep(source)) {
    return;
  }

  const { workflowRunId } = getWorkflowMetadata();
  const analytics: ResearchAnalytics = { contentScope: "shared", traceId: workflowRunId };
  const replaces = await readStaleGuidelineEditionStep(source);

  // oxlint-disable-next-line zoonk/no-silent-catch -- A failed lookup is rethrown below once it's recorded, so the run's failure reports it.
  const [found] = await Promise.allSettled([
    replaces
      ? findNewerEdition({ analytics, replaces, source })
      : findSource({ analytics, source }),
  ]);

  const sourceId = found.status === "fulfilled" ? found.value : (replaces?.sourceId ?? null);

  await recordSourceLookupStep({ source, sourceId });

  if (found.status === "rejected") {
    throw found.reason;
  }
}
