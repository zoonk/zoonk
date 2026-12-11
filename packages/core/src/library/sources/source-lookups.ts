import "server-only";
import { type SourceLookup, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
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

const ANY_COUNTRY = "ZZ";

function isFresh(lookup: Pick<SourceLookup, "checkedAt" | "kind">): boolean {
  return (
    getSourceValidUntil({ fetchedAt: lookup.checkedAt, topic: getLookupTopic(lookup.kind) }) >
    new Date()
  );
}

function findLookup(source: Pick<SourceRequest, "issuer" | "kind" | "language" | "name">) {
  return prisma.sourceLookup.findUnique({ where: { lookupKey: toSourceLookupKey(source) } });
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

/**
 * Internal workflow bridge: the edition a guideline's lookup found before its 30 days ran out, which
 * a new lookup searches past for a newer one. Null for a law, for a guideline found nowhere and for
 * a lookup still fresh.
 */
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

/** Internal workflow bridge: a stored edition's title and opening, as the judge reads them. */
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

  await prisma.sourceLookup.upsert({
    create: { ...key, checkedAt, searchPlan, sourceId },
    update: { checkedAt, searchPlan, sourceId },
    where: { lookupKey: key },
  });

  // Learners see a law's title in citations, and a page's own can be just "L9784". A guideline keeps
  // the title its document gives itself, which names its edition.
  if (sourceId && source.kind === "law") {
    await retitleFileNameSource({ sourceId, title: source.name });
  }
}

function readStrings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

/** What a check needs to look the lookup up again; null for a law lookup kept from before plans. */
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
    officialDomains: readStrings(plan.officialDomains),
    queries: readStrings(plan.queries),
    searchTerms: readStrings(plan.searchTerms),
  };
}

/**
 * A law is read from its official site's whole text, read by the current reader: a cut text loses
 * its last articles, and an older reader cut laws sooner and kept their revoked wording. A guideline
 * cut at the length limit is kept: its opening sections, read from the current edition, beat a
 * writer's memory.
 */
function isAcceptableText({
  candidate,
  source,
}: {
  candidate: ResearchSourceCandidate;
  source: SourceRequest;
}): boolean {
  const whole =
    source.kind === "guideline" || (candidate.length ?? 0) < getMaxTextLength("regulation");

  return (
    candidate.length !== null &&
    candidate.length > 0 &&
    whole &&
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
