import "server-only";
import { type SourceLookup, db, tables } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { isJsonObject, readStringArray } from "@zoonk/utils/json";
import { getSourceValidUntil } from "./freshness-schedule";
import { getMaxTextLength } from "./parse-document";
import { retitleFileNameSource } from "./retitle-source";
import { SOURCE_READ_VERSION } from "./source-contract";
import {
  type SourceRequest,
  type SourceSearchPlan,
  type SourceToLookUp,
  getLookupTopic,
  isOfficialSite,
  toSourceLookupKey,
} from "./source-lookup-identity";
import {
  type ReplacedEdition,
  type ResearchSourceCandidate,
  type StoredSourcesRequest,
  judgeResearchSources,
  loadResearchSourceCandidates,
  searchStoredResearchSources,
} from "./stored-research-sources";

function isFresh(lookup: Pick<SourceLookup, "checkedAt" | "kind">): boolean {
  return (
    getSourceValidUntil({ fetchedAt: lookup.checkedAt, topic: getLookupTopic(lookup.kind) }) >
    new Date()
  );
}

function findLookup(source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">) {
  return db.query.sourceLookups
    .findFirst({ where: { ...toSourceLookupKey(source) } })
    .then((row) => row ?? null);
}

/**
 * Null when the document hasn't been looked up in the last 30 days; `sourceId` is null when nothing
 * was found.
 */
export async function readSourceLookup(
  source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">,
): Promise<{ sourceId: string | null } | null> {
  const lookup = await findLookup(source);
  return lookup && isFresh(lookup) ? { sourceId: lookup.sourceId } : null;
}

/** Internal workflow bridge: null for a law, a guideline found nowhere and a lookup still fresh. */
export async function readStaleGuidelineEdition(
  source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">,
): Promise<{ edition: ReplacedEdition; sourceId: string } | null> {
  if (source.kind !== "guideline") {
    return null;
  }

  const lookup = await findLookup(source);

  if (!lookup?.sourceId || isFresh(lookup)) {
    return null;
  }

  const edition = await readSourceEdition(lookup.sourceId);
  return edition ? { edition, sourceId: lookup.sourceId } : null;
}

/** Internal workflow bridge, not an app authorization boundary. */
export async function readSourceEdition(sourceId: string): Promise<ReplacedEdition | null> {
  const [stored] = await loadResearchSourceCandidates([sourceId]);
  return stored ? { opening: stored.item.opening ?? null, title: stored.item.title } : null;
}

function toSearchPlan(source: SourceToLookUp): SourceSearchPlan {
  return {
    officialDomains: [...source.officialDomains],
    queries: [...source.queries],
    searchTerms: [...source.searchTerms],
  };
}

export async function recordSourceLookup({
  source,
  sourceId,
}: {
  source: SourceToLookUp;
  sourceId: string | null;
}): Promise<void> {
  const key = toSourceLookupKey(source);
  const checkedAt = new Date();
  const searchPlan = toSearchPlan(source);

  await db
    .insert(tables.sourceLookups)
    .values({ ...key, checkedAt, searchPlan, sourceId })
    .onConflictDoUpdate({
      set: source.kind === "law" ? { checkedAt, searchPlan, sourceId } : { checkedAt, sourceId },
      target: [
        tables.sourceLookups.kind,
        tables.sourceLookups.issuer,
        tables.sourceLookups.language,
        tables.sourceLookups.name,
      ],
    });

  // Learners see a law's title in citations, and a page's own can be just "L9784". A guideline keeps
  // the title its document gives itself, read with the edition its stored text belongs to.
  if (sourceId && source.kind === "law") {
    await retitleFileNameSource({ sourceId, title: source.name });
  }
}

/** Null for a law lookup kept from before search plans were stored. */
export function toLookupToRepeat(
  lookup: Pick<SourceLookup, "issuer" | "kind" | "language" | "name" | "searchPlan">,
): SourceToLookUp | null {
  const plan = lookup.searchPlan;

  if (!isJsonObject(plan)) {
    return null;
  }

  return {
    issuer: lookup.issuer,
    kind: lookup.kind,
    language: lookup.language,
    name: lookup.name,
    officialDomains: readStringArray(plan.officialDomains),
    queries: readStringArray(plan.queries),
    searchTerms: readStringArray(plan.searchTerms),
  };
}

/**
 * Internal workflow bridge. A guideline's plan is the one stored by the shared content that first
 * named it, since a private naming comes from one learner's own words: it may check a guideline
 * shared content already reads, never look up a new one or choose the sites its edition comes from.
 */
export async function readLookupToRun({
  isPrivate,
  source,
}: {
  isPrivate: boolean;
  source: SourceToLookUp;
}): Promise<SourceToLookUp | null> {
  if (source.kind === "law") {
    return source;
  }

  const lookup = await findLookup(source);

  if (lookup) {
    return toLookupToRepeat(lookup);
  }

  return isPrivate ? null : source;
}

/** A page this short with no article is a site's menu around a law its script loads, not the law. */
const MIN_LAW_CHARACTERS_WITHOUT_ARTICLES = 5000;

/**
 * A cut law loses its last articles, and an older reader kept revoked wording. A guideline cut at the
 * length limit is kept: its opening sections, from the current edition, beat a writer's memory.
 */
function isWholeText({
  candidate: { hasArticles, length },
  source,
}: {
  candidate: ResearchSourceCandidate;
  source: SourceRequest;
}): boolean {
  if (!length) {
    return false;
  }

  return (
    source.kind === "guideline" ||
    (length < getMaxTextLength("regulation") &&
      (hasArticles || length >= MIN_LAW_CHARACTERS_WITHOUT_ARTICLES))
  );
}

function isAcceptableText({
  candidate,
  source,
}: {
  candidate: ResearchSourceCandidate;
  source: SourceRequest;
}): boolean {
  return (
    isWholeText({ candidate, source }) &&
    candidate.replacedById === null &&
    candidate.readVersion === SOURCE_READ_VERSION &&
    isOfficialSite({ domains: source.officialDomains, url: candidate.url })
  );
}

function toStoredRequest({
  replaces,
  source,
}: {
  replaces?: StoredSourcesRequest["replaces"];
  source: SourceRequest;
}): StoredSourcesRequest {
  return {
    country: source.kind === "law" ? source.issuer : ANY_COUNTRY,
    language: source.language,
    name: source.name,
    publisher: source.kind === "guideline" ? source.issuer : null,
    replaces,
    searchTerms: source.searchTerms,
    topic: getLookupTopic(source.kind),
  };
}

async function judgeSources({
  ids,
  replaces,
  source,
}: {
  ids: readonly string[];
  replaces?: StoredSourcesRequest["replaces"];
  source: SourceRequest;
}): Promise<string[]> {
  const candidates = await loadResearchSourceCandidates(
    ids.filter((id) => id !== replaces?.sourceId),
  );

  return judgeResearchSources({
    candidates: candidates.filter((candidate) => isAcceptableText({ candidate, source })),
    request: toStoredRequest({ replaces, source }),
  });
}

/**
 * Internal workflow bridge: a stored copy of the document's current official text, when one fits.
 * With `replaces`, only a newer edition than that one.
 */
export async function findStoredSource({
  replaces,
  source,
}: {
  replaces?: StoredSourcesRequest["replaces"];
  source: SourceRequest;
}): Promise<string | null> {
  const ids = await searchStoredResearchSources(toStoredRequest({ replaces, source }));
  const [found] = await judgeSources({ ids, replaces, source });

  return found ?? null;
}

/**
 * Internal workflow bridge: whether a source just stored is the document's current official text,
 * and with `replaces`, a newer edition than that one.
 */
export async function isAcceptedSource({
  replaces,
  source,
  sourceId,
}: {
  replaces?: StoredSourcesRequest["replaces"];
  source: SourceRequest;
  sourceId: string;
}): Promise<boolean> {
  const accepted = await judgeSources({ ids: [sourceId], replaces, source });
  return accepted.length > 0;
}
