import { type FoundSourceDocument } from "@zoonk/ai/tasks/research/find-official-sources";
import { type ResearchAnalytics } from "@zoonk/core/library/sources/research-analytics";
import {
  type SourceToLookUp,
  getLookupTopic,
  isOfficialSite,
} from "@zoonk/core/library/sources/source-lookup-identity";
import { type ReplacedSource } from "@zoonk/core/library/sources/write-source-notice";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { getWorkflowMetadata } from "workflow";
import { findSourcesStep } from "./steps/find-sources-step";
import { planSharedSourceSearchStep } from "./steps/plan-research-step";
import {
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

type Lookup = { analytics: ResearchAnalytics; replaces?: ReplacedSource; source: SourceToLookUp };

/** What sites call a law's text with its amendments in, such as "l8112cons.htm" or "normaatualizada". */
const CONSOLIDATED = /compila|consolid|cons\.htm|atualizad|actualizad|com alterações/iu;

function isConsolidated({ title, url }: FoundSourceDocument): boolean {
  return CONSOLIDATED.test(`${title} ${url}`);
}

/** An address that says it holds the amended text comes before one that may be the law as first published. */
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
    .toSorted((first, second) => Number(isConsolidated(second)) - Number(isConsolidated(first)))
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
      // Learners see a law's title in citations, and a page's own can be just "L9784".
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

/** A lookup by another name that replaced the edition first decides which edition both record. */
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
 * Every lesson naming the law reads what this finds, so one learner's own goal never chooses the
 * sites. A guideline's are already the ones shared content first named.
 */
async function planPrivateLaw(source: SourceToLookUp): Promise<SourceToLookUp> {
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
 * A search that fails after its retries is recorded as finding nothing new, so lessons go on with
 * what was found before, or without the text, until it's looked up again.
 */
export async function sourceLookupWorkflow({
  isPrivate = false,
  source: named,
}: {
  isPrivate?: boolean;
  source: SourceToLookUp;
}): Promise<void> {
  "use workflow";

  if (await readSourceLookupStep(named)) {
    return;
  }

  const source = isPrivate && named.kind === "law" ? await planPrivateLaw(named) : named;

  // Recording nothing found would keep other lessons from looking the law up for 30 days.
  if (source.officialDomains.length === 0) {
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
